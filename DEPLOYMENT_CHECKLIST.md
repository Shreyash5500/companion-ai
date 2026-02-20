# Production Deployment Checklist

## Pre-Deployment

- [ ] All tests passing locally and in CI/CD
- [ ] Code reviewed and approved
- [ ] Database migrations tested on staging
- [ ] Environment variables configured in production
- [ ] Secrets (API keys, JWT secrets) stored in AWS Secrets Manager
- [ ] SSL certificates configured
- [ ] DNS records updated
- [ ] CDN (CloudFront) configured

## Infrastructure

- [ ] RDS PostgreSQL (read replicas configured for HA)
- [ ] ElastiCache Redis configured with automatic failover
- [ ] Application Load Balancer configured
- [ ] VPC security groups configured
- [ ] Auto-scaling policies configured
- [ ] CloudWatch alarms configured for:
  - [ ] High CPU usage
  - [ ] High memory usage
  - [ ] Database connection errors
  - [ ] API error rates
  - [ ] WebSocket connection drops

## Monitoring & Logging

- [ ] Sentry configured for error tracking
- [ ] CloudWatch Logs enabled
- [ ] Log rotation configured
- [ ] ELK Stack (Elasticsearch, Logstash, Kibana) configured (optional)
- [ ] Application Performance Monitoring (APM) enabled
- [ ] Dashboard created in CloudWatch

## Security

- [ ] HTTPS enforced (redirect HTTP to HTTPS)
- [ ] Security headers configured:
  - [ ] Content-Security-Policy
  - [ ] X-Frame-Options
  - [ ] X-Content-Type-Options
  - [ ] Strict-Transport-Security
- [ ] CORS configured correctly
- [ ] Rate limiting configured
- [ ] WAF (Web Application Firewall) rules configured
- [ ] Regular security audits scheduled

## Database

- [ ] Automated backups configured
- [ ] Point-in-time recovery tested
- [ ] Backup retention policy set
- [ ] Read replicas for load distribution
- [ ] Parameter groups optimized for production
- [ ] pgvector extension installed and configured

## Frontend

- [ ] Source maps disabled in production
- [ ] Analytics configured (Google Analytics, Mixpanel, etc.)
- [ ] Error reporting configured
- [ ] Service Workers/PWA configured
- [ ] Asset compression enabled (gzip, brotli)
- [ ] Cache headers configured correctly
- [ ] CDN cache invalidation working

## Backend

- [ ] Debug logging disabled
- [ ] Request/response logging optimized
- [ ] Database connection pooling configured
- [ ] Redis cluster configured
- [ ] Rate limiting thresholds set
- [ ] API timeouts configured
- [ ] Graceful shutdown handling

## Deployment Process

- [ ] Database migrations run successfully
- [ ] Rolling deployment configured (zero downtime)
- [ ] Health check endpoints responding
- [ ] Load balancer target groups healthy
- [ ] All services registered
- [ ] Runbook created for common issues

## Post-Deployment

- [ ] Verify all APIs working
- [ ] Test authentication flow
- [ ] Test chat functionality
- [ ] Check WebSocket connections
- [ ] Verify admin panel access
- [ ] Monitor logs for errors
- [ ] Monitor metrics dashboard
- [ ] Send notification to team
- [ ] Create incident communication if issues found

## Performance Targets

- [ ] API response time: < 200ms (p95)
- [ ] WebSocket connection: < 500ms
- [ ] Database query: < 100ms (p95)
- [ ] Error rate: < 0.1%
- [ ] Uptime: 99.9%

## Rollback Plan

If critical issues occur:
1. Rollback to previous version in ECS
2. Restore from database snapshot if needed
3. Clear Redis cache
4. Update DNS if required
5. Communicate status to team
