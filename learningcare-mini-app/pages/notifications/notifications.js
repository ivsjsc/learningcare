const app = getApp();
import api from '../../utils/api';

Page({
  data: {
    notifications: [],
    filteredNotifications: [],
    unreadCount: 0,
    activeTab: 'all',
  },

  async onLoad() {
    await this.loadNotifications();
  },

  async loadNotifications() {
    const { firebaseUid } = app.globalData;
    if (!firebaseUid) return;

    try {
      const response = await api.getNotifications(firebaseUid, 50);
      
      if (response.success) {
        const notifs = response.data;
        const unreadCount = notifs.filter(n => !n.read).length;
        
        this.setData({
          notifications: notifs,
          unreadCount,
        });
        
        this.filterNotifications();
      }
    } catch (error) {
      console.error('Failed to load notifications:', error);
    }
  },

  filterNotifications() {
    const { notifications, activeTab } = this.data;
    
    let filtered = notifications;
    
    if (activeTab === 'unread') {
      filtered = notifications.filter(n => !n.read);
    } else if (activeTab === 'tuition') {
      filtered = notifications.filter(n => n.type === 'tuition');
    }
    
    this.setData({ filteredNotifications: filtered });
  },

  onTabChange(e) {
    const tab = e.currentTarget.dataset.tab;
    this.setData({ activeTab: tab });
    this.filterNotifications();
  },

  async onNotifTap(e) {
    const notifId = e.currentTarget.dataset.id;
    const notif = this.data.notifications.find(n => n.id === notifId);
    
    if (!notif.read) {
      // Mark as read
      const { firebaseUid } = app.globalData;
      try {
        await api.markNotificationRead(firebaseUid, notifId);
        
        // Update local state
        const notifications = this.data.notifications.map(n => 
          n.id === notifId ? { ...n, read: true } : n
        );
        
        this.setData({
          notifications,
          unreadCount: this.data.unreadCount - 1,
        });
        
        this.filterNotifications();
      } catch (error) {
        console.error('Failed to mark notification as read:', error);
      }
    }
    
    // Navigate if has action
    if (notif.actionUrl) {
      za.navigate({ url: notif.actionUrl });
    }
  },

  onActionTap(e) {
    const { action, notifId } = e.currentTarget.dataset;
    
    // Mark as read
    this.onNotifTap({ currentTarget: { dataset: { id: notifId } } });
    
    // Execute action
    if (action.url) {
      za.navigate({ url: action.url });
    }
  },
});
