import React, { Component } from "react";
import { PropTypes } from "prop-types";
import { withTranslation } from "react-i18next";
import { AiFillBoxPlot } from "react-icons/ai";
import ContainerDimensions from "react-container-dimensions";
import { Card, Space, Button, Switch, Tooltip } from "antd";
import appActions from "../../redux/app/actions";
import { connect } from "react-redux";
import Wrapper from "./index.style";
import GenomeRangePanel from "./genomeRangePanel";
import LegendMultiBrush from "./legend-multi-brush";
import { MarkedGenesSelectConnected, MarkedGenesStripConnected, readStored, store, readCancer, storeCancer } from "./markedGenes";
const margins = {
  padding: 12
};

class LegendPanel extends Component {
  state = { marked: readStored(), cancer: readCancer() };
  setCancer = (cancer) => { storeCancer(cancer); this.setState({ cancer }); };
  setMarked = (marked) => { store(marked); this.setState({ marked }); };

  render() {
    const { selectedCoordinate, defaultDomain, domains, updateDomains } = this.props;
    const isDefault = !defaultDomain || (domains.length === 1 && domains[0].toString() === defaultDomain.toString());
    return (
      <Wrapper>
        <Card
          size="small"
          title={
            <Space>
              <span role="img" className="anticon anticon-dashboard">
                <AiFillBoxPlot />
              </span>
              <span>
                {selectedCoordinate}
              </span>
            </Space>
          }
          extra={
            <Space>
              <Tooltip title="Mark well-established cancer genes (373 from the OncoKB cancer gene list). Labels appear where there is room; zoom in for more.">
                <span style={{ whiteSpace: "nowrap" }}>
                  <Switch size="small" checked={this.state.cancer} onChange={this.setCancer} /> Cancer genes
                </span>
              </Tooltip>
              <MarkedGenesSelectConnected value={this.state.marked} onChange={this.setMarked} />
              <GenomeRangePanel />
              <Button
                size="small"
                disabled={isDefault}
                title="One window showing the whole genome"
                onClick={() => updateDomains([defaultDomain])}
              >
                Reset view
              </Button>
            </Space>
          }
        >          
          <ContainerDimensions>
            {({ width }) => {
              return <>
                <LegendMultiBrush className="ant-wrapper" {...{ width: (width - 2 * margins.padding) }} />
                <MarkedGenesStripConnected names={this.state.marked} cancer={this.state.cancer} width={width - 2 * margins.padding} />
              </>;
            }}
          </ContainerDimensions>
        </Card>
      </Wrapper>
    );
  }
}
LegendPanel.propTypes = {
};
LegendPanel.defaultProps = {
};
const mapDispatchToProps = (dispatch) => ({
  updateDomains: (domains) => dispatch(appActions.updateDomains(domains)),
});
const mapStateToProps = (state) => ({
  selectedCoordinate: state.App.selectedCoordinate,
  defaultDomain: state.App.defaultDomain,
  domains: state.App.domains,
});
export default connect(mapStateToProps, mapDispatchToProps)(withTranslation("common")(LegendPanel));