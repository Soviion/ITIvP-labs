'use strict';

const { applyDemoProfiles } = require('./data/demoDoctorProfiles');

const LIST_COLUMNS = ['education', 'career', 'focus', 'achievements', 'languages'];
const COLUMNS = ['position', 'start_year', 'quote', 'about', ...LIST_COLUMNS, 'photo', 'photo_updated_at'];

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  // Профиль врача, который видят пациенты, переезжает из кода клиента в базу: врач редактирует его в своём кабинете
  async up(queryInterface, Sequelize) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const add = (name, definition) => queryInterface.addColumn('doctors', name, definition, { transaction });

      await add('position', { type: Sequelize.STRING(160), allowNull: true });
      await add('start_year', { type: Sequelize.SMALLINT, allowNull: true });
      await add('quote', { type: Sequelize.STRING(200), allowNull: true });
      await add('about', { type: Sequelize.TEXT, allowNull: true });
      // списки: образование и опыт работы — массивы объектов, остальное — массивы строк
      for (const name of LIST_COLUMNS) {
        await add(name, { type: Sequelize.JSONB, allowNull: false, defaultValue: Sequelize.literal("'[]'::jsonb") });
      }
      // фото уже уменьшено сервером до 480×480 (services/avatarImage.js); photo_updated_at нужен для адреса без старого кэша
      await add('photo', { type: Sequelize.BLOB, allowNull: true });
      await add('photo_updated_at', { type: Sequelize.DATE, allowNull: true });

      await applyDemoProfiles(queryInterface, { transaction });
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      for (const name of [...COLUMNS].reverse()) await queryInterface.removeColumn('doctors', name, { transaction });
    });
  },
};
