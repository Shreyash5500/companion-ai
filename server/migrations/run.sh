#!/bin/bash

# Database migration runner
# Usage: bash run.sh <database_url>

DATABASE_URL="${1:-$DATABASE_URL}"

if [ -z "$DATABASE_URL" ]; then
  echo "Error: DATABASE_URL not provided"
  echo "Usage: bash run.sh <database_url>"
  exit 1
fi

echo "Running migrations..."

# Run each migration
for migration in migrations/*.sql; do
  echo "Applying $migration..."
  psql "$DATABASE_URL" -f "$migration"
  if [ $? -eq 0 ]; then
    echo "✓ $migration applied successfully"
  else
    echo "✗ $migration failed"
    exit 1
  fi
done

echo "✓ All migrations completed"
