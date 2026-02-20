#!/bin/bash

# Companion AI - Setup Script
# This script sets up the entire project for local development

set -e

echo "🚀 Setting up Companion AI..."

# Colors for output
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check prerequisites
echo -e "${BLUE}Checking prerequisites...${NC}"

if ! command -v node &> /dev/null; then
    echo -e "${YELLOW}Node.js not found. Please install Node.js 18+ first.${NC}"
    exit 1
fi

if ! command -v npm &> /dev/null; then
    echo -e "${YELLOW}npm not found. Please install npm first.${NC}"
    exit 1
fi

echo -e "${GREEN}✓ Node.js $(node -v)${NC}"
echo -e "${GREEN}✓ npm $(npm -v)${NC}"

# Check for Docker (optional but recommended)
if command -v docker &> /dev/null; then
    echo -e "${GREEN}✓ Docker $(docker -v)${NC}"
else
    echo -e "${YELLOW}⚠ Docker not found. You can still run locally without Docker.${NC}"
fi

# Setup Frontend
echo -e "\n${BLUE}Setting up Frontend...${NC}"

if [ ! -f ".env" ]; then
    echo "Creating .env file from .env.example..."
    cp .env.example .env
    echo -e "${YELLOW}⚠ Update .env with your configuration${NC}"
fi

if [ ! -d "node_modules" ]; then
    echo "Installing frontend dependencies..."
    npm install
else
    echo "Frontend dependencies already installed"
fi

echo -e "${GREEN}✓ Frontend setup complete${NC}"

# Setup Backend
echo -e "\n${BLUE}Setting up Backend...${NC}"

if [ ! -d "server" ]; then
    echo -e "${YELLOW}Error: server directory not found${NC}"
    exit 1
fi

cd server

if [ ! -f ".env" ]; then
    echo "Creating server/.env file from .env.example..."
    cp .env.example .env
    echo -e "${YELLOW}⚠ Update server/.env with your configuration:${NC}"
    echo "  - OPENAI_API_KEY"
    echo "  - LEMONSLICE_API_KEY"
    echo "  - Database credentials (if not using Docker)"
fi

if [ ! -d "node_modules" ]; then
    echo "Installing backend dependencies..."
    npm install
else
    echo "Backend dependencies already installed"
fi

echo -e "${GREEN}✓ Backend setup complete${NC}"

cd ..

# Check for Docker Compose
echo -e "\n${BLUE}Checking Docker Compose...${NC}"

if command -v docker-compose &> /dev/null; then
    echo -e "${GREEN}✓ Docker Compose found${NC}"
    echo -e "\n${YELLOW}To start with Docker:${NC}"
    echo "  docker-compose up"
else
    echo -e "${YELLOW}Docker Compose not found.${NC}"
    echo -e "\n${YELLOW}To start locally without Docker:${NC}"
    echo "  Terminal 1: cd server && npm run dev"
    echo "  Terminal 2: npm run dev"
fi

# Summary
echo -e "\n${GREEN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo -e "${GREEN}✓ Setup Complete!${NC}"
echo -e "${GREEN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"

echo -e "\n${BLUE}Next steps:${NC}"
echo "1. Update .env and server/.env with your API keys"
echo "2. Start the application:"
echo "   docker-compose up  (with Docker)"
echo "   OR"
echo "   npm run dev  (Terminal 1)"
echo "   cd server && npm run dev  (Terminal 2)"
echo ""
echo "3. Open http://localhost:5173 (frontend) or http://localhost (Docker)"
echo ""
echo -e "${YELLOW}Resources:${NC}"
echo "- README.md - Project overview"
echo "- AWS_DEPLOYMENT.md - Production deployment guide"
echo "- DEPLOYMENT_CHECKLIST.md - Pre-deployment checklist"
echo ""
