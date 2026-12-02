import { API_URL } from '../config';

// Представление профиля врача для интерфейса. Сами данные и фото хранятся в базе и приходят вместе с врачом из API,
// врач редактирует их в своём кабинете. Здесь только то, чего в базе нет: рисованный портрет для врача без фото.

const PALETTE = [
  { skin: '#f3d6bd', hair: '#5b3a28', bg: '#d4e9e1' },
  { skin: '#eecfb0', hair: '#2e2420', bg: '#dfe6f0' },
  { skin: '#f5dcc6', hair: '#c9a15b', bg: '#f1e3dc' },
  { skin: '#e8c3a0', hair: '#3b2a20', bg: '#e3e9db' },
];

// Краткая должность для строки записи: «Врач-терапевт»
export const doctorTitle = (doctor) => `Врач-${(doctor.specialty?.name ?? '').toLowerCase()}`;

// Адрес фото с номером версии: после замены фото адрес меняется, и браузер не показывает старое из кэша
export const doctorPhotoUrl = (doctor) => (doctor?.id && doctor.photoVersion
  ? `${API_URL}/doctors/${doctor.id}/photo?v=${doctor.photoVersion}`
  : null);

function lookFor(doctor) {
  const female = /(на|ва)$/.test(doctor.middleName ?? '');
  return { gender: female ? 'f' : 'm', style: female ? 'long' : 'short', ...PALETTE[(doctor.id ?? 0) % PALETTE.length] };
}

// doctor — объект врача из API. Незаполненные разделы остаются пустыми: страницы их просто не показывают
export function profileFor(doctor) {
  const startYear = doctor.startYear ?? null;
  return {
    look: lookFor(doctor),
    photo: doctorPhotoUrl(doctor),
    position: doctor.position || (doctor.specialty?.name ? doctorTitle(doctor) : ''),
    startYear,
    experience: startYear ? Math.max(0, new Date().getFullYear() - startYear) : null,
    quote: doctor.quote ?? '',
    about: doctor.about ?? '',
    education: doctor.education ?? [],
    career: doctor.career ?? [],
    focus: doctor.focus ?? [],
    achievements: doctor.achievements ?? [],
    languages: doctor.languages ?? [],
  };
}

// «год»/«года»/«лет»
export const yearsWord = (n) => {
  const rest = n % 100;
  if (rest > 10 && rest < 20) return 'лет';
  return { 1: 'год', 2: 'года', 3: 'года', 4: 'года' }[n % 10] ?? 'лет';
};

// «Стаж 12 лет»; null — год начала практики не указан
export const experienceText = ({ experience }) => {
  if (experience === null) return null;
  return experience === 0 ? 'Стаж меньше года' : `Стаж ${experience} ${yearsWord(experience)}`;
};
