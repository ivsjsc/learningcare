import api from './utils/api';

App({
  globalData: {
    firebaseUid: null,
    zaloUserId: null,
    student: null,
    students: [],
    selectedStudentId: null,
    unreadCount: 0,
    isLoggedIn: false,
    tenantId: 'learningcare', // Default tenant
  },

  async onLaunch(options) {
    console.log('LearningCare Mini App launched');
    
    // Check for stored session
    const storedUid = za.getStorageSync('firebaseUid');
    const storedToken = za.getStorageSync('firebaseToken');

    if (storedUid && storedToken) {
      this.globalData.firebaseUid = storedUid;
      this.globalData.isLoggedIn = true;
      api.setToken(storedToken);
      console.log('Restored session for:', storedUid);
    }
  },

  async handleZaloLogin() {
    try {
      // 1. Get Zalo User ID from Mini App
      // Note: This requires the mini app to be running in Zalo
      const zaloUser = await new Promise((resolve, reject) => {
        za.getUserInfo({
          success: (res) => resolve(res.userInfo),
          fail: (err) => reject(err)
        });
      });

      this.globalData.zaloUserId = zaloUser.id;
      console.log('Zalo User identified:', zaloUser.id);

      // 2. If logged in to Firebase, link the account
      if (this.globalData.isLoggedIn) {
        await this.linkZaloAccount();
      }

      return zaloUser;
    } catch (error) {
      console.error('Zalo Login failed:', error);
      return null;
    }
  },

  async linkZaloAccount() {
    if (!this.globalData.zaloUserId || !this.globalData.firebaseUid) return;

    try {
      await api.linkZaloAccount(
        this.globalData.zaloUserId,
        this.globalData.tenantId
      );
      console.log('Zalo account linked successfully');
    } catch (error) {
      console.error('Failed to link Zalo account:', error);
    }
  },

  async loginWithLearningCare(email, password) {
    // In a real production app, you would use Firebase Auth JS SDK here.
    // Since we are in a Zalo Mini App environment without easy NPM install for now,
    // we assume the user provides credentials that we'll verify via a secure endpoint
    // or we'll provide a webview login.

    // FOR PRODUCTION: You should implement a proper Firebase Auth flow.
    // For this implementation, we'll placeholder the logic.
    console.log('Attempting login for:', email);

    // Simulation login for now - in production this would be firebase.auth().signInWithEmailAndPassword
    // and then setting the token to api.setToken(token)

    // After login:
    // this.globalData.isLoggedIn = true;
    // this.globalData.firebaseUid = user.uid;
    // api.setToken(token);
    // za.setStorageSync('firebaseUid', user.uid);
    // za.setStorageSync('firebaseToken', token);
  },

  onShow() {
    console.log('App shown');
  },

  onHide() {
    console.log('App hidden');
  }
});
