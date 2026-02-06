import { StorageService, UserData } from './storageService';

export interface LoginCredentials {
  email: string;
  password: string;
}

export interface SignupData {
  email: string;
  password: string;
  confirmPassword: string;
}

export interface ApiLoginResponse {
  status: string;
  message: string;
  data: {
    accessToken: string;
    refreshToken: string;
    user: {
      userId: number;
      firstName: string;
      lastName: string;
      email: string;
      userrole: number;
      role_name: string;
      customer_id: number;
      company_name: string;
      source: string;
      file_name: string | null;
      permission_ids: number[];
      login_history_id: number;
      landing_url: string;
      terms_accepted: boolean;
      multi_role_enabled: boolean;
    };
  };
}

export interface AuthResponse {
  success: boolean;
  token?: string;
  user?: UserData;
  error?: string;
}

export class AuthService {
  // Validate email format
  static validateEmail(email: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }

  // Validate password strength
  static validatePassword(password: string): boolean {
    // Minimum 6 characters
    return password.length >= 6;
  }

  // Validate signup data
  static validateSignup(data: SignupData): {
    isValid: boolean;
    errors: string[];
  } {
    const errors: string[] = [];

    if (!data.email.trim()) {
      errors.push('Email is required');
    } else if (!this.validateEmail(data.email)) {
      errors.push('Invalid email format');
    }

    if (!data.password) {
      errors.push('Password is required');
    } else if (!this.validatePassword(data.password)) {
      errors.push('Password must be at least 6 characters');
    }

    if (!data.confirmPassword) {
      errors.push('Confirm password is required');
    } else if (data.password !== data.confirmPassword) {
      errors.push('Passwords do not match');
    }

    return {
      isValid: errors.length === 0,
      errors,
    };
  }

  // Validate login data
  static validateLogin(data: LoginCredentials): {
    isValid: boolean;
    errors: string[];
  } {
    const errors: string[] = [];

    if (!data.email.trim()) {
      errors.push('Email is required');
    } else if (!this.validateEmail(data.email)) {
      errors.push('Invalid email format');
    }

    if (!data.password) {
      errors.push('Password is required');
    }

    return {
      isValid: errors.length === 0,
      errors,
    };
  }

  // Login with external API
  static async login(credentials: LoginCredentials): Promise<AuthResponse> {
    try {
      const validation = this.validateLogin(credentials);
      if (!validation.isValid) {
        return {
          success: false,
          error: validation.errors[0],
        };
      }

      // Call external API
      console.log('Login request payload:', credentials);
      const response = await fetch(
        'https://forge-staging-api.onrender.com/gateway/auth/login',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(credentials),
        },
      );

      const responseData: ApiLoginResponse = await response.json();
      console.log('Login response:', responseData);

      if (responseData.status === 'success') {
        // Extract user data from API response
        const apiUser = responseData.data.user;
        const userData: UserData = {
          id: apiUser.userId.toString(),
          email: apiUser.email,
          name: `${apiUser.firstName} ${apiUser.lastName}`,
          tenantId: apiUser.customer_id,
        };

        // Store access token and user data
        await StorageService.storeToken(responseData.data.accessToken);
        await StorageService.storeUser(userData);

        return {
          success: true,
          token: responseData.data.accessToken,
          user: userData,
        };
      } else {
        return {
          success: false,
          error: responseData.message || 'Login failed',
        };
      }
    } catch (error) {
      console.error('Login error:', error);
      return {
        success: false,
        error: 'An error occurred during login',
      };
    }
  }

  // Signup is not supported with external API
  static async signup(_data: SignupData): Promise<AuthResponse> {
    return {
      success: false,
      error:
        'Signup is not supported with this API. Please contact your administrator.',
    };
  }

  // Logout user
  static async logout(): Promise<void> {
    try {
      await StorageService.clearAuthData();
    } catch (error) {
      console.error('Logout error:', error);
      throw new Error('Failed to logout');
    }
  }

  // Check authentication status
  static async checkAuthStatus(): Promise<boolean> {
    return await StorageService.isAuthenticated();
  }
}
