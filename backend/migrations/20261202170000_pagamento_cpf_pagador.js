exports.up = async function (knex) {
  await knex.schema.alterTable("Pagamento_avulso", (table) => {
    table.specificType("cpf_pagador", "CHAR(11)").nullable();
  });
  await knex.raw(`
    UPDATE Pagamento_avulso pa
    JOIN Compra c ON c.id_compra = pa.fk_Compra_id_compra
       SET pa.cpf_pagador = c.fk_Cliente_cpf
     WHERE pa.cpf_pagador IS NULL
  `);
};

exports.down = async function (knex) {
  await knex.schema.alterTable("Pagamento_avulso", (table) => {
    table.dropColumn("cpf_pagador");
  });
};
