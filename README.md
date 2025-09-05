# Duplicate Tab Focuser

Prevents duplicate tabs by focusing existing ones when you click external links.

## Features

🎯 **Smart Detection** - Automatically finds existing tabs with the same URL  
🔄 **Auto Focus** - Switches to existing tab instead of opening duplicates  
🔧 **User Control** - Option to open new tab anyway via notification  
📊 **Activity Tracking** - Shows recent actions in popup  
⚙️ **Easy Toggle** - Enable/disable with one click

## How It Works

1. Click a link from external apps (Slack, email, etc.)
2. Extension checks if that URL is already open
3. Focuses the existing tab instead of opening a duplicate
4. Shows notification with option to open new tab anyway

## Installation

### Chrome/Chromium
1. Clone or download this repository
2. Go to `chrome://extensions/` and enable "Developer mode"
3. Click "Load unpacked" and select the extension directory

### Firefox
1. Clone or download this repository
2. Rename `manifest-v2.json` to `manifest.json` (backup the original first)
3. Go to `about:debugging` → "This Firefox" → "Load Temporary Add-on"
4. Select the `manifest.json` file

## Usage

Click the extension icon to toggle on/off and view recent actions.

## Privacy

🔒 **Data Access** - Only accesses tab URLs and titles for duplicate detection  
💾 **Local Storage** - Stores settings and recent actions locally only  
🌐 **No External Data** - No data sent to external servers  
⚡ **Minimal Activity** - Only runs when actively preventing duplicates

## License

MIT
