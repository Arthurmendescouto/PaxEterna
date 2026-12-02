exports.up = async function (knex) {
  await knex.raw(`
    ALTER TABLE Pagamento_avulso
      MODIFY COLUMN data_pagamento DATE NOT NULL,
      MODIFY COLUMN forma_pagamento ENUM('dinheiro', 'cartao de credito', 'cartao de debito', 'pix', 'boleto') NOT NULL
  `);
  await knex.raw(`
    ALTER TABLE Pagamento_contrato
      MODIFY COLUMN data_pagamento DATE NOT NULL,
      MODIFY COLUMN forma_pagamento ENUM('dinheiro', 'cartao de credito', 'cartao de debito', 'pix', 'boleto') NOT NULL
  `);
};

exports.down = async function (knex) {
  await knex.raw(`
    ALTER TABLE Pagamento_avulso
      MODIFY COLUMN data_pagamento DATE NULL,
      MODIFY COLUMN forma_pagamento ENUM('dinheiro', 'cartao de credito', 'cartao de debito', 'pix', 'boleto') NULL
  `);
  await knex.raw(`
    ALTER TABLE Pagamento_contrato
      MODIFY COLUMN data_pagamento DATE NULL,
      MODIFY COLUMN forma_pagamento ENUM('dinheiro', 'cartao de credito', 'cartao de debito', 'pix', 'boleto') NULL
  `);
};
