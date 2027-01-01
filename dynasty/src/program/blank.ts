import { MOTIVATIONS, type Motivation } from '../core/types';
export const emptyGrades = () => Object.fromEntries(MOTIVATIONS.map((k) => [k, 50])) as Record<Motivation, number>;
