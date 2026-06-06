/**
 * LearningCare API Client for Zalo Mini App
 *
 * Adapts Zalo Mini App requests to Firebase Unified Callables.
 * Region: asia-southeast1
 */

const BASE_URL = 'https://asia-southeast1-ivscentercare.cloudfunctions.net';

class ApiClient {
  constructor() {
    this.baseUrl = BASE_URL;
    this.idToken = null;
  }

  /**
   * Set the Firebase ID Token for authenticated requests
   * @param {string} token
   */
  setToken(token) {
    this.idToken = token;
  }

  /**
   * Call a Firebase Callable Function
   * @param {string} functionName
   * @param {Object} data
   */
  async callFunction(functionName, data = {}) {
    const url = `${this.baseUrl}/${functionName}`;
    
    const headers = {
      'Content-Type': 'application/json',
    };

    if (this.idToken) {
      headers['Authorization'] = `Bearer ${this.idToken}`;
    }

    try {
      // Using global fetch (supported in Zalo Mini App environment)
      const response = await fetch(url, {
        method: 'POST',
        headers: headers,
        body: JSON.stringify({ data }),
      });

      const json = await response.json();

      if (!response.ok) {
        const error = json.error || { message: 'Unknown error', status: 'INTERNAL' };
        throw new Error(error.message || 'API request failed');
      }

      // Firebase Callable returns result in 'result' field
      return json.result;
    } catch (error) {
      console.error(`API Error [${functionName}]:`, error.message);
      throw error;
    }
  }

  // --- Auth & Account Linking ---

  async linkZaloAccount(zaloUserId, tenantId, parentId = null, studentId = null) {
    return this.callFunction('linkZaloAccount', {
      zaloUserId,
      tenantId,
      parentId,
      studentId
    });
  }

  async getZaloUserLink() {
    return this.callFunction('getZaloUserLink');
  }

  // --- Dashboards & Data ---

  async getParentDashboard(studentId = null) {
    return this.callFunction('getLearningCareParentDashboard', { studentId });
  }

  async getStudentDashboard(studentId = null) {
    return this.callFunction('getLearningCareStudentDashboard', { studentId });
  }

  async getPortalSnapshot() {
    return this.callFunction('getLearningCarePortalSnapshot');
  }

  // --- Notifications ---

  async getNotificationPreferences() {
    return this.callFunction('getNotificationPreferences');
  }

  async updateNotificationPreferences(updates) {
    return this.callFunction('updateNotificationPreferences', updates);
  }

  // --- Legacy Mappings (if needed for compatibility during transition) ---

  async getStudentSummary(studentId) {
    // Maps to Parent Dashboard for a specific student
    const res = await this.getParentDashboard(studentId);
    return res;
  }
}

export default new ApiClient();
