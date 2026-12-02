const { Doctor, Specialty } = require('../models');
const cache = require('./cache');

// Сбрасывает кеш справочника при любом изменении врачей или специальностей через модели: из профиля врача,
// раздела администратора или REST. Поэтому каждому такому месту не нужно помнить о кеше самому.
const HOOKS = ['afterSave', 'afterDestroy', 'afterRestore', 'afterUpsert', 'afterBulkCreate', 'afterBulkUpdate', 'afterBulkDestroy', 'afterBulkRestore'];

function changed(...args) {
  const options = args[args.length - 1];
  const drop = () => { cache.invalidate('directory'); };
  // внутри транзакции — только после фиксации: иначе соседний запрос успел бы снова закешировать старые данные
  if (options?.transaction) options.transaction.afterCommit(drop);
  else drop();
}

[Doctor, Specialty].forEach((Model) => {
  HOOKS.forEach((hook) => Model.addHook(hook, 'directoryCache', changed));
});
