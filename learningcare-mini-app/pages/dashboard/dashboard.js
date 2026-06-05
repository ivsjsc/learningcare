const app = getApp();
import api from '../../utils/api';

Page({
  data: {
    student: {},
    recentActivity: [],
  },

  computed: {
    studentNameInitial() {
      const name = this.data.student.name || '';
      return name.charAt(0).toUpperCase() || '?';
    }
  },

  async onLoad() {
    await this.loadDashboardData();
  },

  async loadDashboardData() {
    const { firebaseUid } = app.globalData;
    if (!firebaseUid) return;

    try {
      const response = await api.getStudentDetails(firebaseUid);
      
      if (response.success) {
        this.setData({
          student: response.data,
          recentActivity: response.data.recentActivity || [],
        });
      }
    } catch (error) {
      console.error('Failed to load dashboard data:', error);
    }
  },
});
