'use strict';

// Описания и фото демонстрационных врачей. Нужен для новой базы: миграции выполняются, когда врачей в ней ещё нет
const { applyDemoProfiles } = require('../migrations/data/demoDoctorProfiles');

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    await applyDemoProfiles(queryInterface);
  },

  // отдельно откатывать нечего: профиль удаляется вместе с врачом (сид 20260921190002)
  async down() {},
};
