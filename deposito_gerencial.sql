-- =============================================================================
--  Novo CD: "Depósito Gerencial" (reconferência do gerente da loja).
--  - Separado dos outros CDs: endereços, estoque, contagens e histórico próprios.
--    Não mexe em Goiânia, Commerce, São Paulo... (não tem "local" em comum).
--  - Modo "Rua": no mapa as colunas aparecem como Rua (Rua 1, Rua 2...) e as
--    posições em ordem natural (A, B, C... ou A1, A2...).
--  - Começa vazio: o gerente cria as ruas e posições em "Gerenciar endereços"
--    com este CD selecionado no topo, e adiciona os itens pelo Microvix.
--  Depois: em Usuários, libere o CD só para o gerente (admin já enxerga todos).
--  Importe no phpMyAdmin, no banco ecoman77_deposito (clique nele na coluna
--  da esquerda ANTES de Importar). Pode rodar de novo sem duplicar.
-- =============================================================================

SET NAMES utf8mb4;

INSERT INTO `depositos` (`nome`, `ordem_posicoes`, `ativo`, `created_at`, `updated_at`)
SELECT 'Depósito Gerencial', 'alfabetica', 1, NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM `depositos` WHERE `nome` = 'Depósito Gerencial');

-- Conferência: deve aparecer o CD novo, com ordem_posicoes = alfabetica
SELECT `id`, `nome`, `ordem_posicoes`, `local`, `ativo`
FROM `depositos`
WHERE `nome` = 'Depósito Gerencial';
