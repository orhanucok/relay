#!/bin/bash
echo "========================================="
echo "      Relay Setup Wizard Starting..."
echo "========================================="
echo ""
echo "Installing dependencies and building..."
npm install
echo ""
npm run init
echo ""
echo "Press Enter to exit..."
read
