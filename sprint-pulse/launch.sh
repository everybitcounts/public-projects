#!/bin/bash
#
# SprintPulse Launcher
# Starts both the web server and Jira proxy with one command.
#

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo ""
echo -e "${BLUE}╔══════════════════════════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║              SprintPulse Launcher v1.0.0                     ║${NC}"
echo -e "${BLUE}╚══════════════════════════════════════════════════════════════╝${NC}"
echo ""

# Get the directory where this script is located
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
cd "$SCRIPT_DIR"

# Check for Node.js
if ! command -v node &> /dev/null; then
    echo -e "${RED}❌ Node.js is not installed${NC}"
    echo "   Please install Node.js from https://nodejs.org/"
    exit 1
fi

# Check for http-server
if ! command -v http-server &> /dev/null; then
    echo -e "${YELLOW}📦 Installing http-server globally...${NC}"
    npm install -g http-server
fi

# Kill any existing processes on our ports
echo -e "${YELLOW}🧹 Cleaning up any existing processes...${NC}"
lsof -ti:8080 2>/dev/null | xargs kill -9 2>/dev/null || true
lsof -ti:3001 2>/dev/null | xargs kill -9 2>/dev/null || true
sleep 1

# Start the Jira proxy in the background
echo -e "${GREEN}🚀 Starting Jira proxy on http://127.0.0.1:3001...${NC}"
node jira-proxy.js &
PROXY_PID=$!

# Give the proxy a moment to start
sleep 1

# Start the web server
echo -e "${GREEN}🌐 Starting web server on http://localhost:8080...${NC}"
http-server -p 8080 -c-1 --cors &
SERVER_PID=$!

# Give the server a moment to start
sleep 2

# Open in default browser
echo -e "${GREEN}🌍 Opening SprintPulse in your browser...${NC}"
if [[ "$OSTYPE" == "darwin"* ]]; then
    open "http://localhost:8080"
elif [[ "$OSTYPE" == "linux-gnu"* ]]; then
    xdg-open "http://localhost:8080" 2>/dev/null || true
elif [[ "$OSTYPE" == "msys" ]] || [[ "$OSTYPE" == "cygwin" ]]; then
    start "http://localhost:8080"
fi

echo ""
echo -e "${GREEN}╔══════════════════════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║                 SprintPulse is running!                      ║${NC}"
echo -e "${GREEN}╠══════════════════════════════════════════════════════════════╣${NC}"
echo -e "${GREEN}║  Web App:    http://localhost:8080                           ║${NC}"
echo -e "${GREEN}║  Jira Proxy: http://127.0.0.1:3001                           ║${NC}"
echo -e "${GREEN}╠══════════════════════════════════════════════════════════════╣${NC}"
echo -e "${GREEN}║  Press Ctrl+C to stop all services                           ║${NC}"
echo -e "${GREEN}╚══════════════════════════════════════════════════════════════╝${NC}"
echo ""

# Cleanup function
cleanup() {
    echo ""
    echo -e "${YELLOW}Shutting down SprintPulse...${NC}"
    kill $PROXY_PID 2>/dev/null || true
    kill $SERVER_PID 2>/dev/null || true
    echo -e "${GREEN}✅ SprintPulse stopped${NC}"
    exit 0
}

# Trap Ctrl+C and cleanup
trap cleanup SIGINT SIGTERM

# Wait for processes
wait
