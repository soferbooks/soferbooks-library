'use strict';
import PropTypes from 'prop-types';
import React from 'react';

import {
  TouchableOpacity,
  Text,
  View,
} from 'react-native';

import {
  CategoryColorLine, Header, PageHeader,
} from '../Misc';

import AutocompleteList from './AutocompleteList';
import SearchBar from './SearchBar';
import styles from '../Styles';
import strings from '../LocalizedStrings';
import { parseMeasureQuery } from '../shiurim/shiurim';
import { ShiurCard } from '../shiurim/ShiurCard';
import { shelfForQuery } from './localAutocomplete';
import { authorForQuery } from './authors';

class AutocompletePage extends React.Component {
  static propTypes = {
    interfaceLanguage:   PropTypes.oneOf(["english", "hebrew"]).isRequired,
    theme:           PropTypes.object.isRequired,
    themeStr:        PropTypes.string.isRequired,
    onBack:          PropTypes.func.isRequired,
    openSearch:      PropTypes.func.isRequired,
    setIsNewSearch:  PropTypes.func.isRequired,
    query:           PropTypes.string.isRequired,
    onChange:        PropTypes.func.isRequired,
    openRef:         PropTypes.func.isRequired,
    openTextTocDirectly: PropTypes.func.isRequired,
    setCategories:   PropTypes.func.isRequired,
    openUri:         PropTypes.func.isRequired,
    openAuthor:      PropTypes.func,
  };

  constructor(props) {
    super(props);
    this.state = {
      queryRef: null,
      shouldQueryOpenToc: false,
      queryIndex: null,
    };
  }

  componentDidMount() {
    this._originalQuery = this.props.query;
    this._autocomplete.onQueryChange(this.props.query);
  }

  setQueryRef = (queryRef, queryIndex, shouldQueryOpenToc) => {
    this.setState({queryRef, queryIndex, shouldQueryOpenToc});
  };

  back = () => {
    const q = this.props.query || this._originalQuery;
    if (!q) {
      this.props.openNav();
    } else {
      this.search(q);
    }
  };

  search = query => {
    this.props.openSearch('text', query);
  };

  onSearchPress = (...openSearchParams) => {
    if (this.state.queryRef) {
      if (this.state.shouldQueryOpenToc) {
        this.props.openTextTocDirectly(this.state.queryIndex);
      } else {
        this.props.openRef(this.state.queryRef);
      }
    } else {
      // (a shelf's name - an author's, "Rav Ben David" - opens the shelf: his books, which a search
      //  of the texts for his name does not find. Owner, 2026-12-09)
      const shelf = shelfForQuery(this.props.query);
      if (shelf) {
        this.props.setCategories(shelf);
        Sefaria.saveRecentQuery(this.props.query, 'toc', shelf);
        return;
      }
      // (an author's name: his books, in the list - a search of the texts for it is the line under them)
      const author = authorForQuery(this.props.query);
      if (author && this._autocomplete && this._autocomplete.openAuthor(author)) {
        Sefaria.saveRecentQuery(this.props.query, 'author', author);
        return;
      }
      this.props.openSearch(...openSearchParams);
    }
  };

  _getAutocompleteRef = ref => {
    this._autocomplete = ref;
  }

  render() {
    // a measure typed ("4 amos", "revi'is", "כזית"): its size by the poskim above the results (owner, 2026-12-04)
    const measure = parseMeasureQuery(this.props.query);
    return (
      <View style={[styles.menu, {paddingHorizontal: 15}, this.props.theme.mainTextPanel]}>
        <PageHeader><Header titleKey={"common.search"}/></PageHeader>
        <SearchBar
          autoFocus
          onBack={this.props.onBack}
          leftMenuButton="back"
          search={this.onSearchPress}
          query={this.props.query}
          searchType={'text'}
          setIsNewSearch={this.props.setIsNewSearch}
          onChange={this.props.onChange}
          hideSearchButton={true}
        />
        {measure ? (
          <View style={{marginTop: 10}}>
            <ShiurCard id={measure.id} amount={measure.amount} onOpenConverter={this.props.openShiurim} testID="search-shiur" />
          </View>
        ) : null}
        <AutocompleteList
          openUri={this.props.openUri}
          interfaceLanguage={this.props.interfaceLanguage}
          ref={this._getAutocompleteRef}
          theme={this.props.theme}
          themeStr={this.props.themeStr}
          query={this.props.query}
          openRef={this.props.openRef}
          openTextTocDirectly={this.props.openTextTocDirectly}
          setCategories={this.props.setCategories}
          openAuthor={this.props.openAuthor}
          setQueryRef={this.setQueryRef}
          search={this.search}
        />
      </View>
    );
  }
}

export default AutocompletePage;
