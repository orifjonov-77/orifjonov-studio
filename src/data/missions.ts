import { GameModeId, MissionDef } from '../types/game';

export interface GameModeInfo {
  id: GameModeId;
  title: string;
  subtitle: string;
  description: string;
  badge: string;
  accent: string;
}

export const GAME_MODES: GameModeInfo[] = [
  {
    id: 'free_drive',
    title: 'FREE DRIVE',
    subtitle: 'Erkin Sayohat',
    description: "Toshkent ko'chalari, Chorsu bozori, Chimyon tog'lari va magistrallarda cheklovsiz sayohat qiling.",
    badge: 'OPEN WORLD',
    accent: '#ef4444',
  },
  {
    id: 'city_traffic',
    title: 'CITY TRAFFIC',
    subtitle: 'Shahar Tirbandligi',
    description: "Svetoforlar va AI haydovchilar bilan to'la gavjum shahar oqimida mohirona harakatlaning.",
    badge: 'REALISTIC AI',
    accent: '#f59e0b',
  },
  {
    id: 'racing',
    title: 'RACING',
    subtitle: 'Toshkent Gran-Prisi',
    description: "3 ta kuchli raqibga qarshi shahar halqa trassasida 2 davralik poygada g'olib bo'ling!",
    badge: '3 AI RACERS',
    accent: '#dc2626',
  },
  {
    id: 'parking',
    title: 'PARKING CHALLENGE',
    subtitle: 'Aniq Parkovka',
    description: "Savdo markazi va mahalla tor joylariga konuslarga tegmasdan aniq parkovka qiling.",
    badge: '5 STAGES',
    accent: '#3b82f6',
  },
  {
    id: 'drift',
    title: 'DRIFT MODE',
    subtitle: 'Drift Maydoni',
    description: "Maxsus drift maydonida sirpanish burchagi va tezlik kombinatsiyasi bilan rekord o'rnating!",
    badge: 'SCORE ATTACK',
    accent: '#a855f7',
  },
  {
    id: 'highway',
    title: 'HIGHWAY MODE',
    subtitle: 'Toshkent – Samarqand',
    description: "Keng magistralda maksimal tezlikka chiqing va yuqori tezlikda mashinalarni quvib o'ting.",
    badge: 'HIGH SPEED',
    accent: '#10b981',
  },
];

export const MISSIONS: MissionDef[] = [
  {
    id: 'm_city_explore',
    title: 'Toshkent Bo‘ylab Sayohat',
    mode: 'free_drive',
    description: 'Erkin haydash rejimida shahar bo‘ylab 2.0 km masofa bosib o‘ting.',
    reward: 3500,
    targetValue: 2.0,
    unit: 'km',
  },
  {
    id: 'm_traffic_slalom',
    title: 'Shahar Oqimi Ustasi',
    mode: 'city_traffic',
    description: 'Tirbandlik rejimida AI mashinalar yonidan xavfsiz yaqin o‘tib 1500 ball yig‘ing.',
    reward: 5000,
    targetValue: 1500,
    unit: 'pts',
  },
  {
    id: 'm_tashkent_gp',
    title: 'Toshkent Gran-Pri Chempioni',
    mode: 'racing',
    description: 'Poyga rejimida 1-o‘rinni egallab marraga yetib keling.',
    reward: 12000,
    targetValue: 1,
    unit: 'win',
  },
  {
    id: 'm_parking_pro',
    title: 'Parkovka Profisi',
    mode: 'parking',
    description: 'Parkovka rejimida kamida 3 ta bosqichni muvaffaqiyatli yakunlang.',
    reward: 6500,
    targetValue: 3,
    unit: 'stages',
  },
  {
    id: 'm_drift_king',
    title: 'Asaka Drift Qiroli',
    mode: 'drift',
    description: 'Drift rejimida bitta urinishda 5,000 ball to‘plang.',
    reward: 8500,
    targetValue: 5000,
    unit: 'pts',
  },
  {
    id: 'm_highway_flash',
    title: 'Magistral Chaqmog‘i',
    mode: 'highway',
    description: 'Magistral rejimida 160+ km/soat tezlikda harakatlanib 3.0 km masofa bosing.',
    reward: 9500,
    targetValue: 3.0,
    unit: 'km',
  },
];
