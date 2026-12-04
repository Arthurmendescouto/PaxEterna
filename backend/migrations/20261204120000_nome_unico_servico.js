exports.up = async function (knex) {
  const [duplicatas] = await knex.raw(`
    SELECT MIN(id_recurso) AS id_recurso
      FROM Recurso
     WHERE tipo = 'servico'
     GROUP BY CAST(TRIM(nome) AS BINARY)
    HAVING COUNT(*) > 1
     LIMIT 1
  `);
  if (duplicatas.length > 0) {
    throw new Error(
      `Há serviços com nomes duplicados. Revise o grupo que inclui o serviço #${duplicatas[0].id_recurso} antes de aplicar a migration.`
    );
  }

  // A chave é nula para recursos de outros tipos e compara nomes de serviço byte a byte.
  await knex.raw(`
    ALTER TABLE Recurso
      ADD COLUMN chave_nome_servico VARBINARY(400)
        GENERATED ALWAYS AS (
          CASE WHEN tipo = 'servico' THEN CAST(TRIM(nome) AS BINARY) ELSE NULL END
        ) VIRTUAL,
      ADD UNIQUE INDEX uq_recurso_nome_servico (chave_nome_servico)
  `);
};

exports.down = async function (knex) {
  await knex.raw(`
    ALTER TABLE Recurso
      DROP INDEX uq_recurso_nome_servico,
      DROP COLUMN chave_nome_servico
  `);
};
