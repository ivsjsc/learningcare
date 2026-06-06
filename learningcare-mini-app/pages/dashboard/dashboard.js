const app = getApp();
import api from '../../utils/api';

Page({
  data: {
    student: null,
    loading: true,
  },

  async onLoad() {
    await this.loadDashboardData();
  },

  async loadDashboardData() {
    this.setData({ loading: true });
    try {
      const res = await api.getParentDashboard(app.globalData.selectedStudentId);
      
      if (res && res.success && res.data.dashboard) {
        this.setData({
          student: res.data.dashboard,
          loading: false,
        });
      } else {
        this.setData({ loading: false });
      }
    } catch (error) {
      console.error('Failed to load dashboard data:', error);
      this.setData({ loading: false });
    }
  },

  onRefresh() {
    this.loadDashboardData();
  }
});
