const app = getApp();
import api from '../../utils/api';

Page({
  data: {
    student: {},
    parentName: '',
    students: [],
    selectedStudentIndex: 0,
    unreadCount: 0,
    recentNotifications: [],
    today: {},
    currentLesson: '',
    nextClass: '',
  },

  computed: {
    studentNameInitial() {
      const name = this.data.students[this.data.selectedStudentIndex]?.name || '';
      return name.charAt(0).toUpperCase() || '?';
    }
  },

  async onLoad() {
    await this.loadStudentData();
  },

  async onShow() {
    // Refresh data when page is shown
    await this.loadStudentData();
  },

  async loadStudentData() {
    const { firebaseUid } = app.globalData;
    if (!firebaseUid) {
      console.error('No firebaseUid available');
      return;
    }

    try {
      const response = await api.getStudentSummary(firebaseUid);
      
      if (response.success) {
        const data = response.data;
        
        this.setData({
          student: data,
          parentName: data.parentName || 'Phụ huynh',
          students: data.students || [data],
          unreadCount: data.unreadNotifications || 0,
          recentNotifications: (data.notifications || []).slice(0, 3),
          today: data.today || {},
          currentLesson: data.currentLesson || '',
          nextClass: data.nextClass || '',
        });
      }
    } catch (error) {
      console.error('Failed to load student data:', error);
    }
  },

  onStudentChange(e) {
    const index = e.detail.value;
    this.setData({ selectedStudentIndex: index });
    app.globalData.selectedStudentIndex = index;
    this.loadStudentData();
  },

  goToDashboard() {
    za.navigate({ url: '/pages/dashboard/dashboard' });
  },

  goToAttendance() {
    za.navigate({ url: '/pages/attendance/attendance' });
  },

  goToTuition() {
    za.navigate({ url: '/pages/tuition/tuition' });
  },

  goToLearningPath() {
    za.navigate({ url: '/pages/learning-path/learning-path' });
  },

  goToSchedule() {
    za.navigate({ url: '/pages/schedule/schedule' });
  },

  goToNotifications() {
    za.navigate({ url: '/pages/notifications/notifications' });
  },
});
