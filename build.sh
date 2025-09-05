#!/bin/bash

# Build script for Duplicate Tab Focuser extension
# Usage: ./build.sh [chrome|firefox|both]

set -e

BROWSER=${1:-both}
BUILD_DIR="build"
EXTENSION_NAME="duplicate-tab-focuser"

# Clean build directory
rm -rf "$BUILD_DIR"
mkdir -p "$BUILD_DIR"

build_chrome() {
    echo "Building for Chrome/Chromium..."
    
    CHROME_DIR="$BUILD_DIR/chrome"
    mkdir -p "$CHROME_DIR"
    
    # Copy common files
    cp background.js content.js popup.html popup.js LICENSE README.md "$CHROME_DIR/"
    cp manifest.json "$CHROME_DIR/"
    cp -r icons "$CHROME_DIR/"
    
    # Create zip file
    cd "$BUILD_DIR"
    zip -r "${EXTENSION_NAME}-chrome.zip" chrome/
    cd ..
    
    echo "Chrome build completed: $BUILD_DIR/${EXTENSION_NAME}-chrome.zip"
}

build_firefox() {
    echo "Building for Firefox..."
    
    FIREFOX_DIR="$BUILD_DIR/firefox"
    mkdir -p "$FIREFOX_DIR"
    
    # Copy common files
    cp background.js content.js popup.html popup.js LICENSE README.md "$FIREFOX_DIR/"
    cp manifest-v2.json "$FIREFOX_DIR/manifest.json"
    cp -r icons "$FIREFOX_DIR/"
    
    # Create zip file
    cd "$BUILD_DIR"
    zip -r "${EXTENSION_NAME}-firefox.zip" firefox/
    cd ..
    
    echo "Firefox build completed: $BUILD_DIR/${EXTENSION_NAME}-firefox.zip"
}

case $BROWSER in
    chrome)
        build_chrome
        ;;
    firefox)
        build_firefox
        ;;
    both)
        build_chrome
        build_firefox
        ;;
    *)
        echo "Usage: $0 [chrome|firefox|both]"
        echo "  chrome  - Build for Chrome/Chromium browsers"
        echo "  firefox - Build for Firefox"
        echo "  both    - Build for all browsers (default)"
        exit 1
        ;;
esac

echo "Build completed! Files are in the $BUILD_DIR directory."
