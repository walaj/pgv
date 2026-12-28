import React, { Component } from "react";
import { connect } from "react-redux";
import { Select } from "antd";
import * as d3 from "d3";
import { measureText } from "../../helpers/utility";
import appActions from "../../redux/app/actions";

// A short list of genes the user names, drawn in every genome window at any zoom level.
// Independent of the full Genes track, which draws every gene in view.

const STORE = "pgv-marked-genes";
const gapX = 24; // same window layout as the plots below
const rowH = 13;
const color = "#d62728";
const cancerColor = "#3b5b92";
const CANCER = "pgv-cancer-genes";
const maxCancerLevels = 4; // cancer-gene labels beyond this many rows are dropped; the tick stays

const readCancer = () => {
  try {
    const p = new URLSearchParams(
      window.location.search || window.location.hash.replace(/^#/, "")
    ).get("cancer");
    if (p !== null) return p !== "0" && p !== "false";
    return window.localStorage.getItem(CANCER) === "1";
  } catch (e) {
    return false;
  }
};
const storeCancer = (on) => {
  try {
    window.localStorage.setItem(CANCER, on ? "1" : "0");
  } catch (e) {}
};
// public/genes/cancer_genes.json: { source, genes: { SYMBOL: "oncogene" | "tumor suppressor" | ... } }
let cancerList = null;
const loadCancer = () => {
  if (!cancerList)
    cancerList = fetch("genes/cancer_genes.json")
      .then((r) => r.json())
      .then((d) => d.genes || {})
      .catch(() => ({}));
  return cancerList;
};

const readStored = () => {
  try {
    const p = new URLSearchParams(
      window.location.search || window.location.hash.replace(/^#/, "")
    ).get("mark");
    if (p) return p.split(",").map((d) => d.trim()).filter(Boolean);
    return JSON.parse(window.localStorage.getItem(STORE) || "[]");
  } catch (e) {
    return [];
  }
};
const store = (names) => {
  try {
    window.localStorage.setItem(STORE, JSON.stringify(names));
  } catch (e) {}
};

class MarkedGenesSelect extends Component {
  state = { search: "" };

  index() {
    const { genesOptionsList } = this.props;
    if (this.indexFor !== genesOptionsList) {
      this.byName = new Map();
      (genesOptionsList || []).forEach((d) => {
        const k = d.label.toUpperCase();
        if (!this.byName.has(k)) this.byName.set(k, d.label);
      });
      this.indexFor = genesOptionsList;
    }
    return this.byName;
  }

  onSearch = (text) => {
    // a pasted or typed list ("MDM2, CDK4 TP53") adds every exact match at once
    const typed = text.replace(/^[,\s]+/, "");
    if (/[,\s]/.test(typed)) {
      const byName = this.index();
      const found = typed.split(/[,\s]+/).map((d) => byName.get(d.toUpperCase())).filter(Boolean);
      if (found.length) {
        this.props.onChange(Array.from(new Set([...this.props.value, ...found])));
        this.setState({ search: "" });
        return;
      }
    }
    this.setState({ search: text });
  };

  render() {
    const { value, onChange, genesOptionsList } = this.props;
    const q = this.state.search.trim().toUpperCase();
    let options = [];
    if (q.length >= 2 && genesOptionsList) {
      const names = Array.from(this.index().values());
      const starts = names.filter((d) => d.toUpperCase().startsWith(q));
      const has = starts.length < 50 ? names.filter((d) => !d.toUpperCase().startsWith(q) && d.toUpperCase().includes(q)) : [];
      options = [...starts, ...has].slice(0, 50);
    }
    options = Array.from(new Set([...options, ...value])).map((d) => ({ label: d, value: d }));
    return (
      <Select
        mode="multiple"
        allowClear
        showSearch
        size="small"
        style={{ minWidth: 220, maxWidth: 520 }}
        placeholder="Mark genes (e.g. MDM2, CDK4)"
        value={value}
        searchValue={this.state.search}
        onSearch={this.onSearch}
        onChange={(v) => { this.setState({ search: "" }); onChange(v); }}
        filterOption={false}
        options={options}
        notFoundContent={q.length < 2 ? "Type a gene name" : "No such gene"}
      />
    );
  }
}

class MarkedGenesStrip extends Component {
  state = { cancerGenes: null };

  componentDidMount() {
    this.fetchCancer();
  }

  componentDidUpdate() {
    this.fetchCancer();
  }

  fetchCancer() {
    if (this.props.cancer && !this.state.cancerGenes && !this.loading) {
      this.loading = true;
      loadCancer().then((cancerGenes) => this.setState({ cancerGenes }));
    }
  }

  rows() {
    const { genes, names, cancer } = this.props;
    const cg = (cancer && this.state.cancerGenes) || {};
    const key = names.join(",") + "|" + Object.keys(cg).length;
    if (this.rowsFor !== genes || this.rowsKey !== key) {
      const want = new Set([...names, ...Object.keys(cg)]);
      const types = genes.getChild("type").toArray();
      const titles = genes.getChild("title").toArray();
      const seen = new Set();
      this.cached = [];
      for (let i = 0; i < genes.numRows; i++) {
        if (types[i] === "gene" && want.has(titles[i]) && !seen.has(titles[i])) {
          seen.add(titles[i]);
          this.cached.push(genes.get(i).toJSON());
        }
      }
      this.rowsFor = genes;
      this.rowsKey = key;
    }
    return this.cached;
  }

  render() {
    const { genes, names, cancer, domains, width, updateDomains, genomeLength } = this.props;
    const cg = (cancer && this.state.cancerGenes) || null;
    if (!genes || (!names.length && !cg) || !domains || !domains.length || !width) return null;
    const rows = this.rows();
    const marked = new Set(names);
    const stageWidth = width - 2 * gapX;
    const panelWidth = (stageWidth - (domains.length - 1) * gapX) / domains.length;
    let maxLevel = 0;
    const panels = domains.map((domain, index) => {
      const x = d3.scaleLinear().domain(domain).range([0, panelWidth]);
      const placed = []; // label spans already on each row
      const free = (level, a, b) => !(placed[level] || []).some(([p, q]) => a < q + 6 && b > p - 6);
      // the user's own genes claim label space first; cancer genes fit in around them
      const marks = rows
        .filter((d) => d.endPlace >= domain[0] && d.startPlace <= domain[1])
        .sort((a, b) => d3.descending(marked.has(a.title), marked.has(b.title)) || d3.ascending(a.startPlace, b.startPlace))
        .map((d) => {
          const own = marked.has(d.title);
          const x0 = Math.max(0, x(d.startPlace));
          const x1 = Math.min(panelWidth, x(d.endPlace));
          const w = Math.max(own ? 3 : 2, x1 - x0);
          const tw = measureText(d.title, 11);
          const tx = Math.min(Math.max(x0 + w / 2 - tw / 2, 0), Math.max(0, panelWidth - tw));
          let level = 0;
          while (!free(level, tx, tx + tw) && (own || level < maxCancerLevels)) level++;
          if (!own && level >= maxCancerLevels) level = -1; // no room: tick only
          if (level >= 0) {
            (placed[level] = placed[level] || []).push([tx, tx + tw]);
            maxLevel = Math.max(maxLevel, level);
          }
          return { d, x0: Math.min(x0, panelWidth - w), w, tx, tw, level, own, kind: cg && cg[d.title] };
        });
      return { index, marks };
    });
    const labelsH = (maxLevel + 1) * rowH;
    const height = labelsH + 14;
    return (
      <svg width={width} height={height} className="marked-genes" style={{ display: "block" }}>
        {panels.map(({ index, marks }) => (
          <g key={index} transform={`translate(${[gapX + index * (panelWidth + gapX), 0]})`}>
            <line x1={0} x2={panelWidth} y1={height - 5} y2={height - 5} stroke="#ccc" />
            {marks.map(({ d, x0, w, level, tx, own, kind }) => {
              const c = own ? color : cancerColor;
              return (
                <g
                  key={d.title}
                  style={{ cursor: "pointer" }}
                  onClick={() => {
                    const pad = 2 * (d.endPlace - d.startPlace) + 1000;
                    updateDomains([[Math.max(1, Math.floor(d.startPlace - pad)), Math.min(genomeLength, Math.floor(d.endPlace + pad))]]);
                  }}
                >
                  <title>{`${d.title}${kind ? `, ${kind}` : ""}  ${d.chromosome}:${d3.format(",")(d.startPoint)}-${d3.format(",")(d.endPoint)} (${d.strand})  click to zoom to it`}</title>
                  {level >= 0 && <line x1={x0 + w / 2} x2={x0 + w / 2} y1={labelsH - level * rowH - 1} y2={height - 9} stroke={c} strokeWidth={0.75} />}
                  <rect x={x0} y={height - 9} width={w} height={8} fill={c} />
                  {level >= 0 && (
                    <text x={tx} y={labelsH - level * rowH - 3} fontSize={11} fontFamily="Arial" fontWeight={own ? "bold" : "normal"} fill={c}>
                      {d.title}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
        ))}
      </svg>
    );
  }
}

const mapState = (state) => {
  const plot = (state.App.plots || []).find((d) => d.type === "genes");
  return {
    genes: plot && plot.data,
    genesOptionsList: state.App.genesOptionsList,
    domains: state.App.domains,
    genomeLength: state.App.genomeLength,
  };
};
const mapDispatch = (dispatch) => ({
  updateDomains: (domains) => dispatch(appActions.updateDomains(domains)),
});

export const MarkedGenesSelectConnected = connect(mapState)(MarkedGenesSelect);
export const MarkedGenesStripConnected = connect(mapState, mapDispatch)(MarkedGenesStrip);
export { readStored, store, readCancer, storeCancer };
