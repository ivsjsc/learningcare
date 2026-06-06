const app = getApp();
import api from '../../utils/api';

Page({
  data: {
    summary: {},
    invoices: [],
    loading: true,
  },

  async onLoad() {
    await this.loadTuitionData();
  },

  async loadTuitionData() {
    this.setData({ loading: true });
    try {
      const res = await api.getParentDashboard(app.globalData.selectedStudentId);
      
      if (res && res.success && res.data.dashboard) {
        const dash = res.data.dashboard;
        this.setData({
          summary: dash.tuitionSummary || {},
          invoices: dash.recentInvoices || [],
          loading: false,
        });
      } else {
        this.setData({ loading: false });
      }
    } catch (error) {
      console.error('Failed to load tuition data:', error);
      this.setData({ loading: false });
    }
  },
});
