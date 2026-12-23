// VIZIN · logotipo em SVG, redesenhado a partir do Manual de Marca v1.0 (símbolo V-pin + lettering).
// O manual ainda prevê a vetorização final (pág. 12); quando ela chegar, troque só os paths daqui.
import { html } from './ui.js?v=202612222349';

export const COR = { navy: '#101D32', lime: '#B8F34A', branco: '#F4F7F2', grafite: '#26364A' };

// coordenadas no espaço 1932×1932 da arte do símbolo
const V = 'M300 422H640Q615 480 612 552H478L965 1397L1453 552H1313Q1310 480 1283 422H1625Q1665 430 1650 470L995 1605Q965 1640 935 1605L282 470Q270 432 300 422Z';
const PIN = 'M693 736A311 311 0 1 1 1231 736L962 1200ZM826 603a137 137 0 1 0 274 0a137 137 0 1 0-274 0Z';
const LETRAS = [
  'M1020 600H1105L1200 785L1293 600H1378L1233 878H1168Z',
  'M1410 600H1485V878H1410Z',
  'M1530 600H1802V648L1640 812H1802V878H1530V828L1692 662H1530Z',
  'M1846 600H1922V878H1846Z',
  'M1970 600H2035L2205 770V600H2282V878H2218L2018 708V878H1970Z',
];

export const Simbolo = ({ tamanho = 32, cor = 'currentColor', pin = COR.lime, classe = '' }) => html`
  <svg class=${'vz-simbolo ' + classe} width=${tamanho} height=${tamanho} viewBox="262 250 1408 1400" aria-hidden="true">
    <path d=${V} fill=${cor} /><path d=${PIN} fill=${pin} fill-rule="evenodd" />
  </svg>`;

export const Logo = ({ altura = 28, cor = 'currentColor', pin = COR.lime, classe = '' }) => html`
  <svg class=${'vz-logo ' + classe} height=${altura} viewBox="280 395 2015 710" role="img" aria-label="VIZIN">
    <g transform="translate(290 403) scale(0.4964) translate(-275 -270)">
      <path d=${V} fill=${cor} /><path d=${PIN} fill=${pin} fill-rule="evenodd" />
    </g>
    ${LETRAS.map((d) => html`<path d=${d} fill=${cor} />`)}
  </svg>`;

