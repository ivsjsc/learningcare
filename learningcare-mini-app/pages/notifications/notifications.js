const app = getApp();
import api from '../../utils/api';

Page({
  data: {
    notifications: [],
    filteredNotifications: [],
    unreadCount: 0,
    activeTab: 'all',
    loading: true,
  },

  async onLoad() {
    await this.loadNotifications();
  },

  async loadNotifications() {
    this.setData({ loading: true });
    try {
      // In the new system, notifications are part of the dashboard or a separate delivery collection
      // For now we try to get from the dashboard or fallback to an empty list
      const res = await api.getParentDashboard(app.globalData.selectedStudentId);
      
      if (res && res.success && res.data.dashboard) {
        const dash = res.data.dashboard;
        // In the unified system, notifications might be in a separate collection or
        // we might need a dedicated callable. Since we don't have a dedicated
        // 'getNotifications' callable yet in the 55/55 list, we use the ones
        // embedded in the dashboard if any.
        const notifs = dash.recentNotifications || [];
        const unreadCount = dash.unreadNotifications || 0;
        
        this.setData({
          notifications: notifs,
          unreadCount,
          loading: false,
        });
        
        this.filterNotifications();
      } else {
        this.setData({ loading: false });
      }
    } catch (error) {
      console.error('Failed to load notifications:', error);
      this.setData({ loading: false });
    }
  },

  filterNotifications() {
    const { notifications, activeTab } = this.data;
    
    let filtered = notifications;
    
    if (activeTab === 'unread') {
      filtered = notifications.filter(n => !n.read);
    }
    
    this.setData({ filteredNotifications: filtered });
  },

  onTabChange(e) {
    const tab = e.currentTarget.dataset.tab;
    this.setData({ activeTab: tab });
    this.filterNotifications();
  },

  async onNotifTap(e) {
    // Note: Marking as read would require a new callable or updating via Firestore
    // For now we just navigate
    const notifId = e.currentTarget.dataset.id;
    const notif = this.data.notifications.find(n => n.id === notifId);
    
    if (notif && notif.actionUrl) {
      za.navigate({ url: notif.actionUrl });
    }
  },
});
