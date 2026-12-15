import { useHttp } from '@/hooks';
import type { IHttpGenerics, IHttpType } from '@/hooks/types';
import type { ILoginRequestType, ILoginResponseType } from '@projectname/shared';
import type { IAuthUserType } from '@projectname/shared';

export const useAuth = <T extends IHttpGenerics>(params?: IHttpType<T>) =>
  useHttp<T>({
    url: '/auth',
    method: 'get',
    ...params,
  });

export const useLogin = <
  T extends IHttpGenerics = {
    request: ILoginRequestType;
    response: ILoginResponseType;
  },
>(
  params: IHttpType<T>,
) =>
  useHttp<T>({
    url: '/auth/sessions',
    method: 'post',
    ...params,
  });

export const useAdminLogin = <
  T extends IHttpGenerics = {
    request: ILoginRequestType;
    response: ILoginResponseType;
  },
>(
  params: IHttpType<T>,
) =>
  useHttp<T>({
    url: '/auth/admin/sessions',
    method: 'post',
    ...params,
  });

export const useRefreshToken = <
  T extends IHttpGenerics = {
    request: { refreshToken: string };
    response: ILoginResponseType;
  },
>(
  params: IHttpType<T>,
) =>
  useHttp<T>({
    url: '/auth/refresh',
    method: 'post',
    ...params,
  });

export const useForgotPassword = <
  T extends IHttpGenerics = {
    request: { email: string };
    response: { message: string; developmentResetUrl?: string };
  },
>(params?: IHttpType<T>) =>
  useHttp<T>({
    url: '/auth/forgot-password',
    method: 'post',
    ...params,
  });

export const useResetPassword = <
  T extends IHttpGenerics = {
    request: { token: string; newPassword: string };
    response: { message: string };
  },
>(params?: IHttpType<T>) =>
  useHttp<T>({
    url: '/auth/reset-password',
    method: 'post',
    ...params,
  });

export const useUpdateProfile = <
  T extends IHttpGenerics = {
    request: {
      name?: string;
      academicTitle?: string;
      degree?: string;
      managementRole?: string;
      department?: string;
      room?: string;
    };
    response: { user: IAuthUserType; permissions: [] };
  },
>(params?: IHttpType<T>) =>
  useHttp<T>({
    url: '/auth',
    method: 'patch',
    ...params,
  });

export const useChangePassword = <
  T extends IHttpGenerics = {
    request: { currentPassword: string; newPassword: string };
    response: { message: string };
  },
>(params?: IHttpType<T>) =>
  useHttp<T>({
    url: '/auth/password',
    method: 'patch',
    ...params,
  });
