const BASE_URL = 'https://learningcare-api.cloudfunctions.net';

class ApiClient {
  constructor() {
    this.baseUrl = BASE_URL;
  }

  async request(endpoint, options = {}) {
    const url = `${this.baseUrl}${endpoint}`;
    
    try {
      const response = await fetch(url, {
        method: options.method || 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...options.headers,
        },
        body: options.body ? JSON.stringify(options.body) : undefined,
      });

      const data = await response.json();
      
      if (!response.ok) {
        throw new Error(data.error || 'API request failed');
      }

      return data;
    } catch (error) {
      console.error(`API Error [${endpoint}]:`, error.message);
      throw error;
    }
  }

  // Map Zalo user to Firebase UID
  async mapZaloUser(zaloUserId) {
    return this.request(`/miniApp/mapUser/${zaloUserId}`);
  }

  // Get student summary for home page
  async getStudentSummary(firebaseUid) {
    return this.request(`/miniApp/data/${firebaseUid}`);
  }

  // Get notifications
  async getNotifications(firebaseUid, limit = 20) {
    return this.request(`/miniApp/notifications/${firebaseUid}?limit=${limit}`);
  }

  // Mark notification as read
  async markNotificationRead(firebaseUid, notificationId) {
    return this.request(`/miniApp/notifications/${firebaseUid}/${notificationId}/read`, {
      method: 'POST',
    });
  }

  // Get detailed student info
  async getStudentDetails(firebaseUid) {
    return this.request(`/miniApp/student/${firebaseUid}`);
  }

  // Get attendance summary
  async getAttendance(firebaseUid) {
    return this.request(`/miniApp/attendance/${firebaseUid}`);
  }

  // Get tuition info
  async getTuition(firebaseUid) {
    return this.request(`/miniApp/tuition/${firebaseUid}`);
  }

  // Get learning path
  async getLearningPath(firebaseUid) {
    return this.request(`/miniApp/learning-path/${firebaseUid}`);
  }

  // Get schedule
  async getSchedule(firebaseUid, tab = 'upcoming') {
    return this.request(`/miniApp/schedule/${firebaseUid}?tab=${tab}`);
  }
}

export default new ApiClient();
