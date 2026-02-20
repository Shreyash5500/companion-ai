#!/bin/bash

# Make setup script executable
chmod +x setup.sh

# Create necessary directories
mkdir -p server/logs
mkdir -p logs

echo "✓ Post-setup initialization complete"
echo ""
echo "You can now run:"
echo "  bash setup.sh"
echo ""
