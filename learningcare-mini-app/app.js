import { definePage, getAccessToken } from '@zalo-mini-app/api';
import api from './utils/api';

App({
  globalData: {
    firebaseUid: null,
    zaloUserId: null,
    student: null,
    unreadCount: 0,
    baseUrl: 'https://learningcare-api.cloudfunctions.net',
  },

  async onLaunch(options) {
    console.log('LearningCare Mini App launched');
    
    try {
      // Get Zalo user ID
      const accessToken = await getAccessToken();
      this.globalData.zaloUserId = accessToken;
      
      // Map Zalo user to Firebase UID
      const mapping = await api.mapZaloUser(accessToken);
      if (mapping.success) {
        this.globalData.firebaseUid = mapping.firebaseUid;
        
        // Load initial data
        await this.loadInitialData();
      }
    } catch (error) {
      console.error('App initialization failed:', error);
    }
  },

  async loadInitialData() {
    const { firebaseUid } = this.globalData;
    if (!firebaseUid) return;

    try {
      const data = await api.getStudentSummary(firebaseUid);
      if (data.success) {
        this.globalData.student = data.data;
        this.globalData.unreadCount = data.data.unreadNotifications || 0;
      }
    } catch (error) {
      console.error('Failed to load initial data:', error);
    }
  },

  onShow() {
    console.log('App shown');
    // Refresh data when app comes to foreground
    if (this.globalData.firebaseUid) {
      this.loadInitialData();
    }
  },

  onHide() {
    console.log('App hidden');
  }
});
