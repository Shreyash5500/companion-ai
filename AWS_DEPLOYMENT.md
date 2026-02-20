# Companion AI - Production Deployment Guide

## Overview

This guide covers deploying the Companion AI system to AWS using Docker, ECS, RDS, and ElastiCache.

## Architecture

```
┌─────────────────────────────────────────────────────┐
│                  CloudFront (CDN)                    │
└────────────────────┬────────────────────────────────┘
                     │
┌─────────────────────────────────────────────────────┐
│         Application Load Balancer (ALB)              │
└────────────────────┬────────────────────────────────┘
                     │
        ┌────────────┼────────────┐
        │            │            │
    ┌───▼──┐     ┌──▼───┐    ┌──▼───┐
    │ API  │     │ API  │    │ API  │
    │ ECS  │     │ ECS  │    │ ECS  │
    └───┬──┘     └──┬───┘    └──┬───┘
        │           │           │
        └───────────┼───────────┘
                    │
        ┌───────────┼───────────┐
        │           │           │
    ┌──▼──┐   ┌───▼──┐    ┌──▼──┐
    │ RDS │   │Redis │    │ S3  │
    │ PG  │   │Cache │    │     │
    └─────┘   └──────┘    └─────┘
```

## Prerequisites

- AWS Account with appropriate permissions
- AWS CLI v2 configured
- Docker installed locally
- Docker Hub account for image registry
- Domain name and SSL certificate
- GitHub Actions secrets configured

## Step 1: Prepare AWS Account

### Create VPC and Subnets

```bash
# Create VPC
aws ec2 create-vpc --cidr-block 10.0.0.0/16 --tag-specifications 'ResourceType=vpc,Tags=[{Key=Name,Value=companion-ai}]'

# Create public subnets
aws ec2 create-subnet --vpc-id <vpc-id> --cidr-block 10.0.1.0/24 --availability-zone us-east-1a
aws ec2 create-subnet --vpc-id <vpc-id> --cidr-block 10.0.2.0/24 --availability-zone us-east-1b
```

### Create Security Groups

```bash
# ALB Security Group
aws ec2 create-security-group \
  --group-name companion-alb-sg \
  --description "ALB for Companion AI" \
  --vpc-id <vpc-id>

# ECS Security Group
aws ec2 create-security-group \
  --group-name companion-ecs-sg \
  --description "ECS tasks for Companion AI" \
  --vpc-id <vpc-id>

# RDS Security Group
aws ec2 create-security-group \
  --group-name companion-rds-sg \
  --description "RDS for Companion AI" \
  --vpc-id <vpc-id>
```

## Step 2: Create RDS PostgreSQL Database

```bash
aws rds create-db-instance \
  --db-instance-identifier companion-ai-db \
  --db-instance-class db.t3.micro \
  --engine postgres \
  --master-username postgres \
  --master-user-password <STRONG_PASSWORD> \
  --allocated-storage 20 \
  --db-subnet-group-name companion-subnet-group \
  --vpc-security-group-ids <rds-sg-id> \
  --publicly-accessible false \
  --backup-retention-period 30 \
  --multi-az \
  --storage-encrypted \
  --enable-cloudwatch-logs-exports '["postgresql"]'
```

### Run Database Migrations

```bash
# From your local machine
export DATABASE_URL="postgresql://postgres:<STRONG_PASSWORD>@<RDS_ENDPOINT>:5432/companion_ai"
npm run db:migrate --prefix server
```

## Step 3: Create ElastiCache Redis

```bash
aws elasticache create-cache-cluster \
  --cache-cluster-id companion-redis \
  --cache-node-type cache.t3.micro \
  --engine redis \
  --engine-version 7.0 \
  --num-cache-nodes 1 \
  --vpc-security-group-ids <redis-sg-id> \
  --cache-subnet-group-name companion-subnet-group \
  --backup-retention-period 7 \
  --automatic-failover-enabled \
  --at-rest-encryption-enabled \
  --transit-encryption-enabled
```

## Step 4: Push Docker Images

```bash
# Login to Docker Hub
docker login -u <DOCKER_USERNAME> -p <DOCKER_PASSWORD>

# Build and push backend
docker build -f server/Dockerfile -t <DOCKER_USERNAME>/companion-api:latest .
docker push <DOCKER_USERNAME>/companion-api:latest

# Build and push frontend
docker build -f Dockerfile -t <DOCKER_USERNAME>/companion-web:latest .
docker push <DOCKER_USERNAME>/companion-web:latest
```

## Step 5: Create ECS Cluster and Services

### Create Cluster

```bash
aws ecs create-cluster \
  --cluster-name companion-ai-prod \
  --cluster-settings name=containerInsights,value=enabled
```

### Create Task Definition for Backend

```bash
aws ecs register-task-definition \
  --family companion-api \
  --network-mode awsvpc \
  --requires-compatibilities FARGATE \
  --cpu 256 \
  --memory 512 \
  --container-definitions '[
    {
      "name": "companion-api",
      "image": "<DOCKER_USERNAME>/companion-api:latest",
      "portMappings": [{"containerPort": 3000}],
      "environment": [
        {"name": "NODE_ENV", "value": "production"},
        {"name": "DATABASE_URL", "value": "postgresql://..."},
        {"name": "REDIS_URL", "value": "redis://..."}
      ],
      "secrets": [
        {"name": "JWT_SECRET", "valueFrom": "arn:aws:secretsmanager:..."},
        {"name": "OPENAI_API_KEY", "valueFrom": "arn:aws:secretsmanager:..."}
      ],
      "logConfiguration": {
        "logDriver": "awslogs",
        "options": {
          "awslogs-group": "/ecs/companion-api",
          "awslogs-region": "us-east-1",
          "awslogs-stream-prefix": "ecs"
        }
      }
    }
  ]'
```

### Create Service

```bash
aws ecs create-service \
  --cluster companion-ai-prod \
  --service-name companion-api \
  --task-definition companion-api \
  --desired-count 2 \
  --launch-type FARGATE \
  --load-balancers targetGroupArn=arn:aws:elasticloadbalancing:...,containerName=companion-api,containerPort=3000 \
  --network-configuration "awsvpcConfiguration={subnets=[subnet-...],securityGroups=[sg-...],assignPublicIp=DISABLED}"
```

## Step 6: Configure Load Balancer

```bash
# Create ALB
aws elbv2 create-load-balancer \
  --name companion-alb \
  --subnets subnet-1 subnet-2 \
  --security-groups <alb-sg-id> \
  --scheme internet-facing \
  --type application

# Create Target Group
aws elbv2 create-target-group \
  --name companion-api-tg \
  --protocol HTTP \
  --port 3000 \
  --vpc-id <vpc-id> \
  --health-check-path /health \
  --health-check-interval-seconds 30 \
  --health-check-timeout-seconds 5 \
  --healthy-threshold-count 2 \
  --unhealthy-threshold-count 3

# Create Listener
aws elbv2 create-listener \
  --load-balancer-arn <alb-arn> \
  --protocol HTTPS \
  --port 443 \
  --certificates CertificateArn=<ACM_CERT_ARN> \
  --default-actions Type=forward,TargetGroupArn=<tg-arn>
```

## Step 7: Configure CloudFront

```bash
aws cloudfront create-distribution \
  --origin-domain-name <ALB_DNS> \
  --default-root-object index.html \
  --enabled
```

## Step 8: Setup CI/CD with GitHub Actions

1. Create GitHub secrets:
   - `AWS_ACCESS_KEY_ID`
   - `AWS_SECRET_ACCESS_KEY`
   - `DOCKER_USERNAME`
   - `DOCKER_PASSWORD`
   - `SLACK_WEBHOOK`

2. Push code to GitHub:
   ```bash
   git add .
   git commit -m "Initial Companion AI setup"
   git push origin main
   ```

3. GitHub Actions will automatically:
   - Run tests
   - Build Docker images
   - Push to Docker Hub
   - Deploy to ECS

## Step 9: Monitor and Log

### CloudWatch Logs

```bash
# View API logs
aws logs tail /ecs/companion-api --follow

# View specific service
aws logs tail /ecs/companion-api --follow --since 1h
```

### CloudWatch Alarms

```bash
aws cloudwatch put-metric-alarm \
  --alarm-name companion-api-high-cpu \
  --alarm-description "Alert when API CPU is high" \
  --metric-name CPUUtilization \
  --namespace AWS/ECS \
  --statistic Average \
  --period 300 \
  --threshold 80 \
  --comparison-operator GreaterThanThreshold \
  --evaluation-periods 2 \
  --alarm-actions <SNS_TOPIC_ARN>
```

## Step 10: Backup and Recovery

### Enable Automated Backups

```bash
aws rds modify-db-instance \
  --db-instance-identifier companion-ai-db \
  --backup-retention-period 30 \
  --preferred-backup-window "03:00-04:00" \
  --preferred-maintenance-window "sun:04:00-sun:05:00"
```

### Create Manual Snapshot

```bash
aws rds create-db-snapshot \
  --db-instance-identifier companion-ai-db \
  --db-snapshot-identifier companion-ai-backup-$(date +%Y%m%d)
```

## Scaling

### Auto-Scaling for ECS

```bash
aws autoscaling create-auto-scaling-group \
  --auto-scaling-group-name companion-api-asg \
  --launch-template LaunchTemplateName=companion-api,Version='$Latest' \
  --min-size 2 \
  --max-size 10 \
  --desired-capacity 3 \
  --vpc-zone-identifier "subnet-1,subnet-2"
```

## Estimated Monthly Costs

- **RDS (db.t3.micro)**: ~$30
- **ElastiCache (cache.t3.micro)**: ~$20
- **ECS Fargate**: ~$60 (256 CPU, 512 MB, 2 tasks)
- **ALB**: ~$20
- **CloudFront**: ~$20-50 (depends on traffic)
- **Data Transfer**: ~$10-50
- **Total**: ~$160-200/month

## Troubleshooting

### Task failing to start

```bash
aws ecs describe-tasks \
  --cluster companion-ai-prod \
  --tasks <task-arn>
```

### Database connection issues

```bash
# Test connection
psql -h <RDS_ENDPOINT> -U postgres -d companion_ai
```

### Redis connection issues

```bash
# Test connection
redis-cli -h <REDIS_ENDPOINT> -p 6379 ping
```

## See Also

- [DEPLOYMENT_CHECKLIST.md](DEPLOYMENT_CHECKLIST.md)
- [README.md](README.md)
