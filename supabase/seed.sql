-- ============================================
-- TRADE CONTROL - CADASTROS OFICIAIS
-- ============================================

-- GRUPOS COMERCIAIS
insert into public.commercial_groups
(code, name, display_order)
values
  ('CELLA', 'CELLA', 1),
  ('FENIX', 'FÊNIX', 2),
  ('ZTT', 'ZTT', 3)
on conflict (code)
do update set
  name = excluded.name,
  display_order = excluded.display_order;

-- CLASSIFICAÇÕES OFICIAIS
insert into public.classifications
(code, name, display_order)
values
  ('FRALDAS', 'FRALDAS', 1),
  ('LEITES', 'LEITES', 2),
  ('PBM', 'PBM', 3),
  ('VAREJO', 'VAREJO', 4),
  ('GENERICOS', 'GENERICOS', 5),
  ('SUPLEMENTO', 'SUPLEMENTO', 6),
  ('PERFUMARIA', 'PERFUMARIA', 7),
  ('SIMILARES', 'SIMILARES', 8),
  ('DERMOCOSMETICOS', 'DERMOCOSMETICOS', 9),
  ('NOSSAS_MARCAS', 'NOSSAS MARCAS', 10),
  ('PROPAGADO', 'PROPAGADO', 11),
  ('CONVENIENCIA', 'CONVENIENCIA', 12),
  ('PERFUMES', 'PERFUMES', 13)
on conflict (code)
do update set
  name = excluded.name,
  display_order = excluded.display_order;

-- TIPOS DE AÇÕES COMERCIAIS
insert into public.action_types (name, description)
values
  ('Ponta de gôndola', 'Exposição em ponta de gôndola.'),
  ('Display', 'Display de exposição ou balcão.'),
  ('Cestão', 'Ação comercial com cestões.'),
  ('Campanha', 'Campanhas promocionais e comerciais.'),
  ('Marketing', 'Investimentos e ações de marketing.'),
  ('Evento', 'Corridas, convenções e outros eventos.'),
  ('Acordo comercial', 'Acordo comercial sem tipo mais específico.'),
  ('Outras ações', 'Demais ações comerciais.')
on conflict (name) do nothing;

-- REGISTRO DO ARQUIVO HISTÓRICO ORIGINAL
insert into public.legacy_import_batches (
  id,
  source_file_name,
  source_sha256,
  status,
  sheet_count,
  source_row_count,
  notes
)
values (
  'd2f18b6a-1f45-4f7c-9055-202611100001',
  'RECEBIMENTOS DE TRADE 2025-2026(2).xlsx',
  '181105f4fba3e0e514eb2462206519906f79d0d71e52a52cce4741f270a77423',
  'prepared',
  26,
  1406,
  'Lote preparado a partir do arquivo original. Nenhuma normalização ou associação automática foi aplicada.'
)
on conflict (id) do nothing;