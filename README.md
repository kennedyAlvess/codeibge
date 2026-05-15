# CODEIBGE

Pequena CLI em Node.js para ler um CSV com ID e CEP, consultar códigos IBGE via ViaCEP e gerar comandos UPDATE.

Uso:

1. Tenha o Node.js 18+ instalado.
2. Coloque um arquivo CSV com cabeçalho `ID,CEP` chamado `ceps.csv` ou passe um caminho como argumento.
3. Execute:

```bash
node src/index.js ceps.csv updates.sql
```

Isso gera o arquivo `updates.sql` contendo comandos como:

```
UPDATE TABLE SET CDIBGE = 1600303 WHERE ID = 123;
```

Se o ViaCEP não retornar dados para um CEP, o arquivo incluirá uma linha comentada:

```
-- NO IBGE for CEP 00000000 (ID 123)
```
