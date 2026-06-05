const app = getApp();
import api from '../../utils/api';

Page({
  data: {
    tuition: {},
  },

  async onLoad() {
    await this.loadTuitionData();
  },

  async loadTuitionData() {
    const { firebaseUid } = app.globalData;
    if (!firebaseUid) return;

    try {
      const response = await api.getTuition(firebaseUid);
      
      if (response.success) {
        this.setData({
          tuition: response.data,
        });
      }
    } catch (error) {
      console.error('Failed to load tuition data:', error);
    }
  },
});
