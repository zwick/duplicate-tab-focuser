// Content script to handle link clicks and show notifications
class LinkInterceptor {
  constructor() {
    this.setupLinkInterception();
    this.setupMessageListener();
    this.notificationTimeout = null;
  }

  setupLinkInterception() {
    // Debounce link handling to prevent rapid firing
    let linkHandlingTimeout;
    
    const debouncedHandleLinkClick = (event, link) => {
      if (linkHandlingTimeout) {
        clearTimeout(linkHandlingTimeout);
      }
      linkHandlingTimeout = setTimeout(() => {
        this.handleLinkClick(event, link);
      }, 100);
    };

    // Use capture phase to catch events early
    document.addEventListener('click', (event) => {
      const link = event.target.closest('a');
      if (link && link.href && this.isExternalLink(link)) {
        debouncedHandleLinkClick(event, link);
      }
    }, true);

    document.addEventListener('auxclick', (event) => {
      if (event.button === 1) { // Middle click
        const link = event.target.closest('a');
        if (link && link.href && this.isExternalLink(link)) {
          this.handleLinkClick(event, link);
        }
      }
    }, true);

    // Handle keyboard navigation (Enter on focused links)
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && event.target.tagName === 'A') {
        const link = event.target;
        if (link.href && this.isExternalLink(link)) {
          this.handleLinkClick(event, link);
        }
      }
    }, true);
  }

  setupMessageListener() {
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      if (request.action === 'showNotification') {
        this.showNotification(request.data);
        sendResponse({ success: true });
      }
      return false; // Don't keep the message channel open
    });
  }

  showNotification(actionData) {
    // Clear any existing notification timeout
    if (this.notificationTimeout) {
      clearTimeout(this.notificationTimeout);
    }

    // Remove any existing notifications
    const existing = document.querySelector('.duplicate-tab-focuser-notification');
    if (existing) {
      existing.remove();
    }

    // Don't show notifications on extension pages or system pages
    if (window.location.protocol === 'chrome-extension:' || 
        window.location.protocol === 'chrome:' ||
        window.location.protocol === 'moz-extension:') {
      return;
    }

    try {
      // Create notification element with improved accessibility
      const notification = document.createElement('div');
      notification.className = 'duplicate-tab-focuser-notification';
      notification.setAttribute('role', 'alert');
      notification.setAttribute('aria-live', 'polite');
      notification.setAttribute('aria-atomic', 'true');
      notification.setAttribute('tabindex', '-1');
      
      const truncatedUrl = this.truncateUrl(actionData.url);
      const domain = this.extractDomain(actionData.url);
      
      notification.innerHTML = `
        <div class="duplicate-tab-focuser-notification-content">
          <div class="duplicate-tab-focuser-notification-header">
            <div class="duplicate-tab-focuser-notification-icon">🔗</div>
            <div class="duplicate-tab-focuser-notification-title">Duplicate Tab Prevented</div>
            <button class="duplicate-tab-focuser-notification-close" title="Close" aria-label="Close notification">×</button>
          </div>
          <div class="duplicate-tab-focuser-notification-body">
            <div class="duplicate-tab-focuser-notification-text">Switched to existing tab for <strong>${domain}</strong></div>
            <div class="duplicate-tab-focuser-notification-url" title="${actionData.url}">${truncatedUrl}</div>
            <button class="duplicate-tab-focuser-notification-action" aria-label="Open this URL in a new tab anyway">Open New Tab Anyway</button>
          </div>
        </div>
      `;

      // Add styles if not already present
      this.addNotificationStyles();

      // Add event listeners with error handling
      const closeBtn = notification.querySelector('.duplicate-tab-focuser-notification-close');
      const actionBtn = notification.querySelector('.duplicate-tab-focuser-notification-action');
      
      closeBtn.addEventListener('click', (e) => {
        e.preventDefault();
        this.hideNotification(notification);
      });

      actionBtn.addEventListener('click', async (e) => {
        e.preventDefault();
        try {
          await chrome.runtime.sendMessage({
            action: 'openUrlAnyway',
            url: actionData.url
          });
          this.hideNotification(notification);
        } catch (error) {
          console.error('Duplicate Tab Focuser: Error opening URL anyway:', error);
          // Fallback: try to open normally
          window.open(actionData.url, '_blank', 'noopener,noreferrer');
          this.hideNotification(notification);
        }
      });

      // Add to page safely
      if (document.body) {
        document.body.appendChild(notification);

        // Show with animation
        requestAnimationFrame(() => {
          notification.classList.add('duplicate-tab-focuser-show');
        });

        // Auto-hide after 8 seconds
        this.notificationTimeout = setTimeout(() => {
          if (document.body.contains(notification)) {
            this.hideNotification(notification);
          }
        }, 8000);
      }
    } catch (error) {
      console.error('Duplicate Tab Focuser: Error showing notification:', error);
    }
  }

  hideNotification(notification) {
    if (this.notificationTimeout) {
      clearTimeout(this.notificationTimeout);
      this.notificationTimeout = null;
    }

    notification.classList.remove('duplicate-tab-focuser-show');
    notification.classList.add('duplicate-tab-focuser-hide');
    
    setTimeout(() => {
      if (notification.parentNode) {
        notification.parentNode.removeChild(notification);
      }
    }, 300);
  }

  addNotificationStyles() {
    if (document.querySelector('#duplicate-tab-focuser-notification-styles')) return;

    const styles = document.createElement('style');
    styles.id = 'duplicate-tab-focuser-notification-styles';
    styles.textContent = `
      .duplicate-tab-focuser-notification {
        position: fixed;
        top: 20px;
        right: 20px;
        background: white;
        border: 1px solid #e0e0e0;
        border-radius: 8px;
        box-shadow: 0 4px 20px rgba(0,0,0,0.15);
        z-index: 999999;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        font-size: 14px;
        max-width: 350px;
        min-width: 300px;
        opacity: 0;
        transform: translateX(100%);
        transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
        pointer-events: auto;
      }

      .duplicate-tab-focuser-notification.duplicate-tab-focuser-show {
        opacity: 1;
        transform: translateX(0);
      }

      .duplicate-tab-focuser-notification.duplicate-tab-focuser-hide {
        opacity: 0;
        transform: translateX(100%);
      }

      .duplicate-tab-focuser-notification-content {
        padding: 0;
      }

      .duplicate-tab-focuser-notification-header {
        display: flex;
        align-items: center;
        padding: 12px 16px;
        background: #4CAF50;
        color: white;
        border-radius: 8px 8px 0 0;
      }

      .duplicate-tab-focuser-notification-icon {
        font-size: 16px;
        margin-right: 8px;
      }

      .duplicate-tab-focuser-notification-title {
        flex: 1;
        font-weight: 600;
        font-size: 14px;
      }

      .duplicate-tab-focuser-notification-close {
        background: none;
        border: none;
        color: white;
        font-size: 18px;
        cursor: pointer;
        padding: 4px;
        width: 24px;
        height: 24px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 4px;
        opacity: 0.8;
        transition: all 0.2s;
        line-height: 1;
      }

      .duplicate-tab-focuser-notification-close:hover {
        opacity: 1;
        background: rgba(255,255,255,0.1);
        transform: scale(1.1);
      }

      .duplicate-tab-focuser-notification-body {
        padding: 16px;
      }

      .duplicate-tab-focuser-notification-text {
        color: #333;
        margin-bottom: 8px;
        line-height: 1.4;
      }

      .duplicate-tab-focuser-notification-url {
        color: #666;
        font-size: 12px;
        background: #f5f5f5;
        padding: 6px 8px;
        border-radius: 4px;
        margin-bottom: 12px;
        word-break: break-all;
        max-height: 40px;
        overflow: hidden;
        font-family: 'Monaco', 'Menlo', monospace;
      }

      .duplicate-tab-focuser-notification-action {
        background: #2196F3;
        color: white;
        border: none;
        padding: 8px 16px;
        border-radius: 4px;
        cursor: pointer;
        font-size: 12px;
        font-weight: 500;
        transition: all 0.2s;
        width: 100%;
      }

      .duplicate-tab-focuser-notification-action:hover {
        background: #1976D2;
        transform: translateY(-1px);
        box-shadow: 0 2px 8px rgba(33, 150, 243, 0.3);
      }

      .duplicate-tab-focuser-notification-action:active {
        transform: translateY(0);
      }
    `;
    document.head.appendChild(styles);
  }

  extractDomain(url) {
    try {
      return new URL(url).hostname.replace('www.', '');
    } catch (error) {
      return 'unknown site';
    }
  }

  truncateUrl(url) {
    if (url.length <= 60) return url;
    return url.substring(0, 57) + '...';
  }

  isExternalLink(link) {
    try {
      return link.target === '_blank' || 
             (link.href.startsWith('http') && 
             new URL(link.href).origin !== window.location.origin);
    } catch (error) {
      return false;
    }
  }

  async handleLinkClick(event, link) {
    try {
      const settings = await chrome.runtime.sendMessage({ action: 'getSettings' });
      if (!settings || !settings.isEnabled) return;

      const existingTab = await chrome.runtime.sendMessage({ 
        action: 'checkExistingTab', 
        url: link.href 
      });

      if (existingTab) {
        event.preventDefault();
        event.stopPropagation();

        await chrome.runtime.sendMessage({
          action: 'focusTab',
          tabId: existingTab.id,
          windowId: existingTab.windowId
        });

        console.log(`Duplicate Tab Focuser: Prevented duplicate, focused existing tab for ${link.href}`);
      }
    } catch (error) {
      console.error('Duplicate Tab Focuser: Error in link interception:', error);
      // Don't prevent default behavior if there's an error
    }
  }
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => new LinkInterceptor());
} else {
  new LinkInterceptor();
}