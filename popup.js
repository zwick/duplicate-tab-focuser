// Popup script for the extension settings
class PopupController {
  constructor() {
    this.toggleSwitch = document.getElementById('toggleSwitch');
    this.status = document.getElementById('status');
    this.actionList = document.getElementById('actionList');
    this.clearBadgeBtn = document.getElementById('clearBadge');
    
    this.init();
  }

  async init() {
    await this.loadSettings();
    await this.loadRecentActions();
    
    this.toggleSwitch.addEventListener('click', () => this.toggleExtension());
    this.clearBadgeBtn.addEventListener('click', () => this.clearBadge());
  }

  async loadSettings() {
    try {
      const response = await chrome.runtime.sendMessage({ action: 'getSettings' });
      this.updateUI(response.isEnabled);
    } catch (error) {
      console.error('Error loading settings:', error);
      this.updateUI(false);
    }
  }

  async loadRecentActions() {
    try {
      const response = await chrome.runtime.sendMessage({ action: 'getRecentActions' });
      this.updateActionsList(response.actions || []);
    } catch (error) {
      console.error('Error loading recent actions:', error);
      this.updateActionsList([]);
    }
  }

  async toggleExtension() {
    try {
      const response = await chrome.runtime.sendMessage({ action: 'toggleEnabled' });
      this.updateUI(response.isEnabled);
    } catch (error) {
      console.error('Error toggling extension:', error);
    }
  }

  async clearBadge() {
    try {
      await chrome.runtime.sendMessage({ action: 'clearBadge' });
      this.updateActionsList([]);
    } catch (error) {
      console.error('Error clearing badge:', error);
    }
  }

  updateUI(isEnabled) {
    if (isEnabled) {
      this.toggleSwitch.classList.add('active');
      this.status.textContent = 'Extension is enabled';
      this.status.className = 'status enabled';
    } else {
      this.toggleSwitch.classList.remove('active');
      this.status.textContent = 'Extension is disabled';
      this.status.className = 'status disabled';
    }
  }

  updateActionsList(actions) {
    if (actions.length === 0) {
      this.actionList.innerHTML = '<div class="no-actions">No recent actions</div>';
      return;
    }

    this.actionList.innerHTML = actions.map(action => {
      const time = new Date(action.timestamp).toLocaleTimeString();
      const truncatedUrl = this.truncateUrl(action.url);
      
      return `
        <div class="action-item">
          <div class="action-time">${time}</div>
          <div class="action-url">
            <a href="${action.url}" class="action-link" target="_blank" rel="noopener noreferrer">
              ${truncatedUrl}
            </a>
          </div>
        </div>
      `;
    }).join('');

    // Add click listeners to the links
    this.actionList.querySelectorAll('.action-link').forEach(link => {
      link.addEventListener('click', async (e) => {
        e.preventDefault();
        const url = link.href;
        
        try {
          // Open the URL in a new tab
          await chrome.runtime.sendMessage({
            action: 'openUrlAnyway',
            url: url
          });
          
          // Close the popup
          window.close();
        } catch (error) {
          console.error('Error opening URL:', error);
          // Fallback to default behavior
          window.open(url, '_blank');
        }
      });
    });
  }

  truncateUrl(url) {
    if (url.length <= 50) return url;
    return url.substring(0, 47) + '...';
  }
}

// Initialize popup when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  new PopupController();
});