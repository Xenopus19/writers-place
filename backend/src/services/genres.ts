import { Genre } from '../models/index.js';

export const listGenres = () => Genre.findAll({ order: [['name', 'ASC']] });
