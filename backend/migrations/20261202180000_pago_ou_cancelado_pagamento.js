exports.up = async function (knex) {
  await knex.raw("UPDATE Pagamento_avulso SET status = 'cancelado' WHERE status = 'pendente'");
  await knex.raw("UPDATE Pagamento_contrato SET status = 'cancelado' WHERE status = 'pendente'");

  await knex.raw(
    "ALTER TABLE Pagamento_avulso MODIFY status ENUM('pago', 'cancelado') NOT NULL"
  );
  await knex.raw(
    "ALTER TABLE Pagamento_contrato MODIFY status ENUM('pago', 'cancelado') NOT NULL"
  );
};

exports.down = async function (knex) {
  await knex.raw(
    "ALTER TABLE Pagamento_avulso MODIFY status ENUM('pago', 'cancelado', 'pendente') NOT NULL"
  );
  await knex.raw(
    "ALTER TABLE Pagamento_contrato MODIFY status ENUM('pago', 'cancelado', 'pendente') NOT NULL"
  );
};
