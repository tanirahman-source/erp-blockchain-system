#!/bin/bash

echo "======================================"
echo " ERP Blockchain System Startup"
echo "======================================"

# 1. Start Docker
echo ""
echo "[1/4] Checking Docker..."

if ! systemctl is-active --quiet docker; then
    echo "Docker is not running. Starting Docker..."
    sudo systemctl start docker
else
    echo "Docker is already running."
fi

# 2. Start Hyperledger Fabric
echo ""
echo "[2/4] Checking Hyperledger Fabric..."

cd ~/fabric-project/fabric-samples/test-network || exit 1

if docker ps --format '{{.Names}}' | grep -q "peer0.org1"; then
    echo "Fabric network is already running."
else
    echo "Starting Fabric network..."

    ./network.sh up createChannel -ca -c mychannel

    if [ $? -ne 0 ]; then
        echo "ERROR: Failed to start Fabric network."
        exit 1
    fi
fi

# 3. Start Backend
echo ""
echo "[3/4] Starting ERP Backend..."

cd ~/fabric-project/ERP-Blockchain-System/backend || exit 1

if [ ! -d "node_modules" ]; then
    echo "Installing backend dependencies..."
    npm install
fi

echo "Starting Node.js backend..."

# 4. Start server
echo ""
echo "[4/4] ERP Blockchain System is starting..."
echo ""
echo "Dashboard: http://localhost:3000"
echo "Health:    http://localhost:3000/health"
echo ""
echo "======================================"
echo " System Ready"
echo "======================================"
echo ""

node server.js
