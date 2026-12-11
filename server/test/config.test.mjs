import { describe, expect, it, vi } from 'vitest';
import { compose } from '../src/compositor';
import { DEFAULT_CONFIG, validarConfig } from '../src/config';
import worker, { selectMatch } from '../src/index';
import { simulate } from '../src/simulado';

const resolutions = [{ resolution: [128, 64] }, { resolution: [64, 32] }];

describe('validarConfig', () => {
  it('aceita o padrão e os limites das faixas', () => {
    expect(validarConfig(DEFAULT_CONFIG)).toEqual({ ok: true, config: DEFAULT_CONFIG });
    for (const [brilho, rolagem_px_s] of [[5, 6], [100, 30]]) {
      const config = { ...DEFAULT_CONFIG, brilho, rolagem_px_s };
      expect(validarConfig(config)).toEqual({ ok: true, config });
    }
  });

  it.each([
    ['modo', 'ao_vivo'], ['tela_fixa', 'gol'], ['brilho', 4], ['brilho', 101],
    ['rolagem_px_s', 5], ['rolagem_px_s', 31], ['rolagem_px_s', Infinity],
    ['simulado', 'true'], ['standby', undefined], ['extra', false],
  ])('rejeita valor inválido ou campo desconhecido em %s (%s)', (field, value) => {
    const result = validarConfig({ ...DEFAULT_CONFIG, [field]: value });
    expect(result.ok).toBe(false);
    expect(result.erros.join(' ')).toContain(field);
  });

  it.each([[null], [[]], [{}], ['auto']])('rejeita entrada sem configuração completa (%j)', entrada => {
    expect(validarConfig(entrada)).toMatchObject({ ok: false });
  });
});

describe.each(resolutions)('config no painel $resolution', ({ resolution }) => {
  const at = (second, overrides) => {
    const now = new Date(second * 1000);
    return compose(simulate(now), resolution, now, { ...DEFAULT_CONFIG, ...overrides });
  };

  it.each([
    ['auto', 0, ['hoje', 'tabela']],
    ['auto', 20, ['gol', 'ao_vivo']],
    ['auto', 105, ['resultados', 'tabela']],
    ['so_ao_vivo', 0, ['hoje']],
    ['so_ao_vivo', 20, ['gol', 'ao_vivo']],
    ['so_ao_vivo', 55, ['ao_vivo']],
    ['so_ao_vivo', 105, ['hoje']],
    ['so_tabela', 20, ['tabela']],
  ])('%s no segundo %i exibe %j', (modo, second, ids) => {
    const list = at(second, { modo });
    expect(list.config.modo).toBe(modo);
    expect(list.telas.map(screen => screen.id)).toEqual(ids);
  });

  it.each([['hoje', 0], ['resultados', 105], ['tabela', 20]])(
    'tela_fixa mantém %s sem rotação', (tela_fixa, second) => {
      const { telas } = at(second, { modo: 'tela_fixa', tela_fixa });
      expect(telas.map(screen => screen.id)).toEqual([tela_fixa]);
      expect(telas[0].dur_ms).toBe(60_000);
    },
  );

  it.each([['hoje', 20], ['resultados', 0]])(
    'tela_fixa usa a rotação de auto quando %s está indisponível', (tela_fixa, second) => {
      const list = at(second, { modo: 'tela_fixa', tela_fixa });
      expect(list.config).toMatchObject({ modo: 'tela_fixa', tela_fixa });
      expect(list.telas).toEqual(at(second).telas);
    },
  );

  it('standby prevalece sobre um gol e devolve a configuração', () => {
    const config = { ...DEFAULT_CONFIG, brilho: 75, standby: true };
    expect(at(20, config)).toMatchObject({ config, telas: [] });
  });

  it.each([6, 30])('recalcula a duração da tabela em %i px/s', rolagem_px_s => {
    const { telas } = at(20, { modo: 'so_tabela', rolagem_px_s });
    const [{ dur_ms, rolagem }] = telas;
    expect(rolagem.px_s).toBe(rolagem_px_s);
    expect(dur_ms).toBe(2 * rolagem.pausa_ms + Math.ceil((rolagem.altura - rolagem.area_h) * 1000 / rolagem_px_s));
    const fixedTable = at(20, { modo: 'tela_fixa', rolagem_px_s }).telas[0];
    expect(fixedTable.rolagem).toEqual(rolagem);
    expect(fixedTable.dur_ms).toBeGreaterThanOrEqual(dur_ms);
  });

  it.each(['auto', 'so_ao_vivo', 'so_tabela', 'tela_fixa'])('respeita os limites em %s', modo => {
    for (let second = 0; second < 120; second++) {
      const list = at(second, { modo });
      const bytes = new TextEncoder().encode(JSON.stringify(list)).length;
      if (list.telas.every(screen => !screen.rolagem)) expect(bytes).toBeLessThan(8_000);
      for (const screen of list.telas) {
        expect(screen.cmds.length + (screen.fixos?.length ?? 0)).toBeLessThanOrEqual(120);
      }
    }
  });

  it('GET /painel devolve a configuração padrão no schema 1', async () => {
    const [width, height] = resolution;
    const response = await worker.fetch(new Request(`http://localhost/painel?w=${width}&h=${height}`));
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ schema: 1, config: {
      modo: 'auto', tela_fixa: 'tabela', brilho: 55, rolagem_px_s: 14, simulado: false, standby: false,
    } });
  });
});

it('usa o jogo simulado quando forçado ou quando não há provedor real', () => {
  const now = new Date(20_000);
  const simulated = simulate(now);
  const real = { ...simulated, home: 'PAL' };
  const loadRealMatch = vi.fn(() => real);

  expect(selectMatch(now, DEFAULT_CONFIG)).toEqual(simulated);
  expect(selectMatch(now, { ...DEFAULT_CONFIG, simulado: true, simulado_rapido: false }, loadRealMatch)).toEqual(simulated);
  expect(selectMatch(now, { ...DEFAULT_CONFIG, simulado: true }, loadRealMatch)).toEqual(simulate(now, undefined, true));
  expect(loadRealMatch).not.toHaveBeenCalled();
  expect(selectMatch(now, DEFAULT_CONFIG, loadRealMatch)).toBe(real);
  expect(loadRealMatch).toHaveBeenCalledWith(now);
});
