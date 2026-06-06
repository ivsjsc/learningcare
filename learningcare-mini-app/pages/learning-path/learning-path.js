const app = getApp();
import api from '../../utils/api';

Page({
  data: {
    student: null,
    loading: true,
  },

  async onLoad() {
    await this.loadLearningPath();
  },

  async loadLearningPath() {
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
      console.error('Failed to load learning path:', error);
      this.setData({ loading: false });
    }
  },
});
