const app = getApp();
import api from '../../utils/api';

Page({
  data: {
    learningPath: {
      currentLevel: '',
      levelProgress: 0,
      totalLessons: 0,
      completedLessons: 0,
      milestones: [],
      currentLessons: [],
      recommendations: [],
    },
  },

  async onLoad() {
    await this.loadLearningPathData();
  },

  async loadLearningPathData() {
    const { firebaseUid } = app.globalData;
    if (!firebaseUid) return;

    try {
      const response = await api.getLearningPath(firebaseUid);
      
      if (response.success) {
        this.setData({
          learningPath: response.data,
        });
      }
    } catch (error) {
      console.error('Failed to load learning path data:', error);
    }
  },

  onLessonTap(e) {
    const lessonId = e.currentTarget.dataset.id;
    
    // Navigate to lesson detail or start lesson
    console.log('Start lesson:', lessonId);
    
    // For now, show alert
    za.showModal({
      title: 'Bắt đầu bài học',
      content: `Bài học ID: ${lessonId}`,
      showCancel: false,
    });
  },
});
