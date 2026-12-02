import { api } from './api';

// Запросы раздела администратора. Сервер: routes/admin.js. Профиль и медкарта пациента читаются запросами кабинета врача
const once = { retry: false };
const data = (response) => response.data;

// ---------- Пациенты ----------

export const fetchAdminPatients = ({ search, page }, signal) => api
  .get('/admin/patients', { params: { ...(search ? { search } : {}), page }, signal })
  .then(data);

// Сервер принимает только ФИО и телефон: { lastName?, firstName?, middleName?, noMiddleName?, phone? }
export const updateAdminPatient = (patientId, changes) => api.patch(`/admin/patients/${patientId}`, changes, once).then(data);

// Письмо с новым паролем уходит пациенту; сам пароль администратор не получает. Отправка почты бывает долгой
export const resetPatientPassword = (patientId) => api
  .post(`/admin/patients/${patientId}/reset-password`, null, { ...once, timeout: 30_000 })
  .then(data);

// ---------- Врачи ----------

export const fetchAdminDoctors = (signal) => api.get('/admin/doctors', { signal }).then(data);

export const fetchAdminDoctor = (doctorId, signal) => api.get(`/admin/doctors/${doctorId}`, { signal }).then(data);

export const updateAdminDoctor = (doctorId, values) => api.put(`/admin/doctors/${doctorId}`, values, once).then(data);

export const uploadAdminDoctorPhoto = (doctorId, file) => api
  // тело запроса — сам файл, без преобразований (как при загрузке своего фото врачом)
  .put(`/admin/doctors/${doctorId}/photo`, file, { ...once, headers: { 'Content-Type': file.type }, transformRequest: [(body) => body], timeout: 60_000 })
  .then(data);

export const removeAdminDoctorPhoto = (doctorId) => api.delete(`/admin/doctors/${doctorId}/photo`, once).then(data);

export const fetchSpecialties = (signal) => api.get('/specialties', { signal }).then(data);
