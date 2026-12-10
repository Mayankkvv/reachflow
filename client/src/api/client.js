import axios from 'axios'

// One shared Axios instance: every API call goes through here
export const apiClient = axios.create({
  baseURL: '/api',
  timeout: 10000,
})