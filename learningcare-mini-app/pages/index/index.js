const app = getApp();
import api from '../../utils/api';

Page({
  data: {
    isLoggedIn: false,
    student: null,
    students: [],
    selectedStudentIndex: 0,
    parentName: '',
    unreadCount: 0,
    loading: true,
  },

  async onLoad() {
    this.checkLoginStatus();
  },

  async onShow() {
    if (app.globalData.isLoggedIn) {
      await this.loadData();
    }
  },

  checkLoginStatus() {
    const isLoggedIn = app.globalData.isLoggedIn;
    this.setData({ isLoggedIn, loading: !isLoggedIn });
    if (!isLoggedIn) {
      // za.navigate({ url: '/pages/login/login' }); // Navigate to login if not logged in
    } else {
      this.loadData();
    }
  },

  async loadData() {
    this.setData({ loading: true });
    try {
      // Get parent dashboard data (list of students or specific student)
      const res = await api.getParentDashboard(app.globalData.selectedStudentId);
      
      if (res && res.success) {
        if (res.data.students) {
          // List mode - multiple students
          this.setData({
            students: res.data.students,
            isLoggedIn: true,
            loading: false
          });

          // Auto-select first student if none selected
          if (!app.globalData.selectedStudentId && res.data.students.length > 0) {
            this.selectStudent(0);
          }
        } else if (res.data.dashboard) {
          // Detail mode - specific student data
          const dash = res.data.dashboard;
          this.setData({
            student: dash,
            parentName: res.data.parentName || 'Phụ huynh',
            unreadCount: dash.unreadNotifications || 0,
            loading: false
          });
        }
      }
    } catch (error) {
      console.error('Failed to load data:', error);
      this.setData({ loading: false });
    }
  },

  selectStudent(index) {
    const student = this.data.students[index];
    if (student) {
      this.setData({ selectedStudentIndex: index });
      app.globalData.selectedStudentId = student.studentId;
      this.loadData();
    }
  },

  onStudentChange(e) {
    this.selectStudent(e.detail.value);
  },

  // Navigation methods
  goToDashboard() { za.navigate({ url: '/pages/dashboard/dashboard' }); },
  goToAttendance() { za.navigate({ url: '/pages/attendance/attendance' }); },
  goToTuition() { za.navigate({ url: '/pages/tuition/tuition' }); },
  goToLearningPath() { za.navigate({ url: '/pages/learning-path/learning-path' }); },
  goToNotifications() { za.navigate({ url: '/pages/notifications/notifications' }); },
});
