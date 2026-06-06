const app = getApp();
import api from '../../utils/api';

Page({
  data: {
    attendance: {},
    records: [],
    filteredRecords: [],
    activeTab: 'all',
    loading: true,
  },

  async onLoad() {
    await this.loadAttendanceData();
  },

  async loadAttendanceData() {
    this.setData({ loading: true });
    try {
      const res = await api.getParentDashboard(app.globalData.selectedStudentId);
      
      if (res && res.success && res.data.dashboard) {
        const dash = res.data.dashboard;
        const att = dash.attendance || { total: 0, present: 0, absent: 0, late: 0, excused: 0, recent: [] };
        
        this.setData({
          attendance: {
            totalSessions: att.total || 0,
            present: att.present || 0,
            absent: att.absent || 0,
            late: att.late || 0,
            excused: att.excused || 0,
            attendanceRate: att.total > 0 ? Math.round((att.present / att.total) * 100) : 0,
          },
          records: att.recent || [],
          loading: false,
        });
        
        this.filterRecords();
      } else {
        this.setData({ loading: false });
      }
    } catch (error) {
      console.error('Failed to load attendance data:', error);
      this.setData({ loading: false });
    }
  },

  filterRecords() {
    const { records, activeTab } = this.data;
    
    let filtered = records;
    
    if (activeTab === 'present') {
      filtered = records.filter(r => String(r.status).toLowerCase() === 'present');
    } else if (activeTab === 'absent') {
      filtered = records.filter(r => String(r.status).toLowerCase() === 'absent');
    }
    
    this.setData({ filteredRecords: filtered });
  },

  onTabChange(e) {
    const tab = e.currentTarget.dataset.tab;
    this.setData({ activeTab: tab });
    this.filterRecords();
  },
});
