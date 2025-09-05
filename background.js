// Background service worker to handle tab management
// Duplicate Tab Focuser v0.1.0

// Configuration object
const CONFIG = {
  processingTimeout: 1000,
  tabProcessingDelay: 500,
  tabUpdateDelay: 200,
  tabCloseDelay: 150,
  maxRecentActions: 20,
  notificationTimeout: 8000,
  maxNotificationRetries: 3,
  retryBackoffMultiplier: 100,
  trackingParams: [
    'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 
    'ref', 'source', 'fbclid', 'gclid', '_ga', 'mc_cid', 'mc_eid',
    'campaign_id', 'ad_id', 'gad_source', 'gclsrc'
  ],
  skipUrls: [
    'chrome://newtab/',
    'chrome://',
    'chrome-extension://',
    'moz-extension://',
    'about:blank',
    'edge://',
    'brave://',
    'opera://'
  ]
};

class DuplicateTabFocuser {
  constructor() {
    this.isEnabled = true;
    this.recentActions = [];
    this.loadSettings();
    this.setupListeners();
    this.pendingTabs = new Set();
    this.allowedUrls = new Set(); // URLs we explicitly want to allow as new tabs
    this.processingTimeout = CONFIG.processingTimeout;
  }

  async loadSettings() {
    try {
      const result = await chrome.storage.sync.get(['isEnabled']);
      this.isEnabled = result.isEnabled !== false;
    } catch (error) {
      console.error('Duplicate Tab Focuser: Error loading settings:', error);
      this.isEnabled = true; // Default to enabled
    }
  }

  setupListeners() {
    // Listen for new tab creation
    chrome.tabs.onCreated.addListener((tab) => {
      if (this.isEnabled) {
        console.log('Duplicate Tab Focuser: New tab created:', tab.url);
        this.handleNewTab(tab);
      }
    });

    // Listen for tab updates
    chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
      if (this.isEnabled && changeInfo.url && !this.pendingTabs.has(tabId)) {
        console.log('Duplicate Tab Focuser: Tab updated with new URL:', changeInfo.url);
        this.handleTabUpdate(tab);
      }
    });

    // Clean up closed tabs from pending set
    chrome.tabs.onRemoved.addListener((tabId) => {
      this.pendingTabs.delete(tabId);
    });

    // Listen for keyboard shortcuts
    chrome.commands.onCommand.addListener(async (command) => {
      if (command === 'toggle-extension') {
        await this.toggleEnabled();
      }
    });

    // Listen for messages
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      if (request.action === 'checkExistingTab') {
        this.findExistingTab(request.url).then(sendResponse);
        return true;
      } else if (request.action === 'getSettings') {
        sendResponse({ isEnabled: this.isEnabled });
      } else if (request.action === 'toggleEnabled') {
        this.toggleEnabled().then(sendResponse);
        return true;
      } else if (request.action === 'focusTab') {
        this.focusExistingTab(request.tabId, request.windowId).then(sendResponse);
        return true;
      } else if (request.action === 'getRecentActions') {
        sendResponse({ actions: this.recentActions });
      } else if (request.action === 'openUrlAnyway') {
        this.openUrlAnyway(request.url).then(sendResponse);
        return true;
      } else if (request.action === 'clearBadge') {
        this.clearBadge();
        sendResponse({ success: true });
      }
    });
  }

  async handleNewTab(newTab) {
    // Don't process if this URL was explicitly allowed
    if (this.allowedUrls.has(newTab.url)) {
      console.log('Duplicate Tab Focuser: Allowing explicitly requested URL:', newTab.url);
      this.allowedUrls.delete(newTab.url);
      return;
    }

    this.pendingTabs.add(newTab.id);
    
    // Set a timeout to clean up if processing takes too long
    const timeoutId = setTimeout(() => {
      this.pendingTabs.delete(newTab.id);
      console.log('Duplicate Tab Focuser: Processing timeout for tab:', newTab.id);
    }, this.processingTimeout);

    setTimeout(async () => {
      try {
        // Check if tab still exists and hasn't been cleaned up by timeout
        if (!this.pendingTabs.has(newTab.id)) {
          clearTimeout(timeoutId);
          return;
        }

        const currentTab = await chrome.tabs.get(newTab.id);
        await this.checkAndHandleDuplicate(currentTab);
      } catch (error) {
        console.log('Duplicate Tab Focuser: Tab was closed or error occurred:', error.message);
      } finally {
        clearTimeout(timeoutId);
        this.pendingTabs.delete(newTab.id);
      }
    }, 500);
  }

  async handleTabUpdate(updatedTab) {
    // Don't process if this URL was explicitly allowed
    if (this.allowedUrls.has(updatedTab.url)) {
      console.log('Duplicate Tab Focuser: Allowing explicitly requested URL update:', updatedTab.url);
      this.allowedUrls.delete(updatedTab.url);
      return;
    }

    this.pendingTabs.add(updatedTab.id);
    
    const timeoutId = setTimeout(() => {
      this.pendingTabs.delete(updatedTab.id);
    }, this.processingTimeout);

    setTimeout(async () => {
      try {
        if (!this.pendingTabs.has(updatedTab.id)) {
          clearTimeout(timeoutId);
          return;
        }
        await this.checkAndHandleDuplicate(updatedTab);
      } catch (error) {
        console.log('Duplicate Tab Focuser: Error handling tab update:', error.message);
      } finally {
        clearTimeout(timeoutId);
        this.pendingTabs.delete(updatedTab.id);
      }
    }, 200);
  }

  async checkAndHandleDuplicate(tab) {
    // Skip processing for certain URLs
    if (!tab.url || 
        tab.url === 'chrome://newtab/' || 
        tab.url.startsWith('chrome://') || 
        tab.url.startsWith('chrome-extension://') ||
        tab.url.startsWith('moz-extension://') ||
        tab.url === 'about:blank' ||
        tab.url.startsWith('edge://') ||
        tab.url.startsWith('brave://') ||
        tab.url.startsWith('opera://')) {
      return;
    }

    console.log('Duplicate Tab Focuser: Checking for duplicates of:', tab.url);
    
    try {
      const existingTab = await this.findExistingTab(tab.url, tab.id);
      if (existingTab && existingTab.id !== tab.id) {
        // Double-check that the existing tab still exists and has the same URL
        try {
          const verifyTab = await chrome.tabs.get(existingTab.id);
          if (!verifyTab || this.normalizeUrl(verifyTab.url) !== this.normalizeUrl(tab.url)) {
            console.log('Duplicate Tab Focuser: Existing tab verification failed, allowing new tab');
            return;
          }
        } catch (error) {
          console.log('Duplicate Tab Focuser: Existing tab no longer exists, allowing new tab');
          return;
        }

        console.log('Duplicate Tab Focuser: Found existing tab, focusing and closing duplicate');
        
        // Record the action
        const actionData = {
          url: tab.url,
          title: tab.title || this.extractTitleFromUrl(tab.url),
          timestamp: Date.now(),
          existingTabId: existingTab.id
        };
        
        this.recordAction(actionData);
        
        // Focus the existing tab first
        const focusResult = await this.focusExistingTab(existingTab.id, existingTab.windowId);
        
        if (focusResult.success) {
          // Show notification with retry logic
          await this.showActionNotificationWithRetry(actionData);
          
          // Close duplicate tab after a small delay to ensure focus worked
          setTimeout(async () => {
            try {
              await chrome.tabs.remove(tab.id);
              console.log(`Duplicate Tab Focuser: Successfully focused existing tab and closed duplicate for ${tab.url}`);
            } catch (error) {
              console.log('Duplicate Tab Focuser: Could not close duplicate tab:', error.message);
            }
          }, 150);
        } else {
          console.log('Duplicate Tab Focuser: Failed to focus existing tab, keeping new tab');
        }
      }
    } catch (error) {
      console.error('Duplicate Tab Focuser: Unexpected error in checkAndHandleDuplicate:', error);
      // Don't prevent tab creation on unexpected errors
    }
  }

  extractTitleFromUrl(url) {
    try {
      const urlObj = new URL(url);
      const hostname = urlObj.hostname.replace('www.', '');
      const pathParts = urlObj.pathname.split('/').filter(part => part.length > 0);
      
      if (pathParts.length > 0) {
        return `${hostname}/${pathParts[pathParts.length - 1]}`;
      }
      return hostname;
    } catch (error) {
      return 'Unknown Page';
    }
  }

  recordAction(actionData) {
    // Keep only last 20 actions to prevent memory issues
    this.recentActions.unshift(actionData);
    if (this.recentActions.length > 20) {
      this.recentActions = this.recentActions.slice(0, 20);
    }
    
    // Update badge
    this.updateBadge();
  }

  async updateBadge() {
    try {
      const count = this.recentActions.length;
      if (count > 0) {
        const displayCount = count > 99 ? '99+' : count.toString();
        await chrome.action.setBadgeText({ text: displayCount });
        await chrome.action.setBadgeBackgroundColor({ color: '#4CAF50' });
        await chrome.action.setBadgeTextColor({ color: '#FFFFFF' });
      } else {
        await chrome.action.setBadgeText({ text: '' });
      }
    } catch (error) {
      console.log('Duplicate Tab Focuser: Error updating badge:', error.message);
    }
  }

  async clearBadge() {
    this.recentActions = [];
    try {
      await chrome.action.setBadgeText({ text: '' });
    } catch (error) {
      console.log('Duplicate Tab Focuser: Error clearing badge:', error.message);
    }
  }

  async showActionNotificationWithRetry(actionData, maxRetries = 3) {
    for (let retries = 0; retries < maxRetries; retries++) {
      try {
        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tabs[0] && !tabs[0].url.startsWith('chrome://') && !tabs[0].url.startsWith('chrome-extension://')) {
          await chrome.tabs.sendMessage(tabs[0].id, {
            action: 'showNotification',
            data: actionData
          });
          return; // Success
        }
        break; // Can't show notification on system pages
      } catch (error) {
        console.log(`Duplicate Tab Focuser: Could not show notification (attempt ${retries + 1}):`, error.message);
        if (retries < maxRetries - 1) {
          await new Promise(resolve => setTimeout(resolve, 100 * (retries + 1))); // Exponential backoff
        }
      }
    }
  }

  async showActionNotification(actionData) {
    // Inject notification into the focused tab with retry logic
    const maxRetries = 3;
    let retries = 0;
    
    while (retries < maxRetries) {
      try {
        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tabs[0] && !tabs[0].url.startsWith('chrome://') && !tabs[0].url.startsWith('chrome-extension://')) {
          await chrome.tabs.sendMessage(tabs[0].id, {
            action: 'showNotification',
            data: actionData
          });
          break;
        }
      } catch (error) {
        console.log(`Duplicate Tab Focuser: Could not show notification (attempt ${retries + 1}):`, error.message);
        retries++;
        if (retries < maxRetries) {
          await new Promise(resolve => setTimeout(resolve, 100));
        }
      }
    }
  }

  async openUrlAnyway(url) {
    try {
      // Add URL to allowed list to prevent it from being blocked
      this.allowedUrls.add(url);
      
      // Set a timeout to clean up the allowed URL if it's not used
      setTimeout(() => {
        this.allowedUrls.delete(url);
      }, 5000);

      console.log('Duplicate Tab Focuser: Opening URL anyway:', url);
      const newTab = await chrome.tabs.create({ url: url, active: true });
      return { success: true, tabId: newTab.id };
    } catch (error) {
      console.error('Duplicate Tab Focuser: Error opening URL anyway:', error);
      this.allowedUrls.delete(url); // Clean up on error
      return { success: false, error: error.message };
    }
  }

  async focusExistingTab(tabId, windowId) {
    try {
      // First try to update the tab
      await chrome.tabs.update(tabId, { active: true });
      
      // Then try to focus the window
      await chrome.windows.update(windowId, { focused: true });
      
      // Verify the tab is actually active
      const tab = await chrome.tabs.get(tabId);
      if (tab.active) {
        return { success: true };
      } else {
        return { success: false, error: 'Tab could not be activated' };
      }
    } catch (error) {
      console.error('Duplicate Tab Focuser: Error focusing tab:', error);
      return { success: false, error: error.message };
    }
  }

  async findExistingTab(url, excludeTabId = null) {
    if (!url || url.startsWith('chrome://') || url.startsWith('chrome-extension://')) {
      return null;
    }

    try {
      const normalizedUrl = this.normalizeUrl(url);
      const tabs = await chrome.tabs.query({});
      
      // Filter out tabs that are pending processing to avoid race conditions
      const eligibleTabs = tabs.filter(tab => 
        tab.id !== excludeTabId && 
        !this.pendingTabs.has(tab.id) &&
        tab.url &&
        tab.status === 'complete' // Only consider fully loaded tabs
      );
      
      for (const tab of eligibleTabs) {
        if (this.normalizeUrl(tab.url) === normalizedUrl) {
          console.log('Duplicate Tab Focuser: Found matching tab:', tab.url);
          return tab;
        }
      }
    } catch (error) {
      console.error('Duplicate Tab Focuser: Error finding existing tab:', error);
    }
    
    return null;
  }

  /**
   * Normalizes a URL by removing tracking parameters and fragments
   * @param {string} url - The URL to normalize
   * @returns {string} - The normalized URL
   */
  normalizeUrl(url) {
    try {
      const urlObj = new URL(url);
      // Remove hash/fragment
      urlObj.hash = '';
      
      // Remove common tracking parameters
      const trackingParams = [
        'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 
        'ref', 'source', 'fbclid', 'gclid', '_ga', 'mc_cid', 'mc_eid',
        'campaign_id', 'ad_id', 'gad_source', 'gclsrc'
      ];
      trackingParams.forEach(param => {
        urlObj.searchParams.delete(param);
      });
      
      return urlObj.toString();
    } catch (error) {
      return url;
    }
  }

  async toggleEnabled() {
    this.isEnabled = !this.isEnabled;
    try {
      await chrome.storage.sync.set({ isEnabled: this.isEnabled });
      console.log('Duplicate Tab Focuser: Extension', this.isEnabled ? 'enabled' : 'disabled');
      
      // Clear badge when disabled
      if (!this.isEnabled) {
        await this.clearBadge();
      }
      
      return { isEnabled: this.isEnabled };
    } catch (error) {
      console.error('Duplicate Tab Focuser: Error toggling extension:', error);
      return { isEnabled: this.isEnabled, error: error.message };
    }
  }
}

// Initialize the extension
new DuplicateTabFocuser();