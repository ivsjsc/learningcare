const app = getApp();
import api from '../../utils/api';

Page({
  data: {
    attendance: {},
    records: [],
    filteredRecords: [],
    activeTab: 'all',
  },

  async onLoad() {
    await this.loadAttendanceData();
  },

  async loadAttendanceData() {
    const { firebaseUid } = app.globalData;
    if (!firebaseUid) return;

    try {
      const response = await api.getAttendance(firebaseUid);
      
      if (response.success) {
        const data = response.data;
        
        this.setData({
          attendance: {
            totalSessions: data.totalSessions || 0,
            attendedSessions: data.attendedSessions || 0,
            absentSessions: data.absentSessions || 0,
            attendanceRate: data.attendanceRate || 0,
          },
          records: data.records || [],
        });
        
        this.filterRecords();
      }
    } catch (error) {
      console.error('Failed to load attendance data:', error);
    }
  },

  filterRecords() {
    const { records, activeTab } = this.data;
    
    let filtered = records;
    
    if (activeTab === 'attended') {
      filtered = records.filter(r => r.status === 'attended');
    } else if (activeTab === 'absent') {
      filtered = records.filter(r => r.status === 'absent');
    }
    
    this.setData({ filteredRecords: filtered });
  },

  onTabChange(e) {
    const tab = e.currentTarget.dataset.tab;
    this.setData({ activeTab: tab });
    this.filterRecords();
  },
});
