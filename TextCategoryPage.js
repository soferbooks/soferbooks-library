import React from "react";
import {SectionList, View, useWindowDimensions} from "react-native";
import {useGlobalState} from "./Hooks";
import {
    BackButtonRow,
    ButtonToggleSet,
    CategoryButton, CategoryColorLine,
    ContentTextWithFallback,
    FlexFrame,
    InterfaceText,
    LanguageToggleButton, SefariaPressable
} from "./Misc";
import Sefaria from "./sefaria";
import {LearningSchedulesBoxFactory} from "./learningSchedules/LearningSchedulesBox";
import strings, {stringPair} from "./LocalizedStrings";
import * as extras from "./extras";
import {chronological, hasOrder, setChronological, useChronological} from "./bookOrder";

// the tab for what is in the Talmud or the Tosefta beside the two its tabs name: the other libraries'
// shelves and sefarim there (Dicta's, Otzaria's, Chashukei Chemed ...) could not be reached by browsing
export const MORE = '*';
const TABS = { "Talmud": ["Bavli", "Yerushalmi"], "Tosefta": ["Vilna Edition", "Lieberman Edition"] };
const isTab = categories => categories.length === 2 && !!TABS[categories[0]]
    && (categories[1] === MORE || TABS[categories[0]].includes(categories[1]));
const withoutMore = categories => categories.filter(c => c !== MORE);
const moreOf = category => (Sefaria.tocItemsByCategories([category]) || [])
    .filter(x => !x.hidden && !TABS[category].includes(x.category));

/**
 * Return modified categories for cases with category toggles
 * @param categories
 * @returns {string[]|*}
 */
const getDisplayCategories = (categories) => {
    return categories[0] === "Talmud" && categories.length === 1 ?
        ["Talmud", "Bavli"]
        : (categories[0] === "Tosefta" && categories.length === 1) ?
            ["Tosefta", "Vilna Edition"]
            : categories;
};

export const getCategoryTitle = (displayCategories) => {
    if (isTab(displayCategories)) {
        const tocItem = Sefaria.tocObjectByCategories([displayCategories[0]]);
        return {
            en: tocItem.category.toUpperCase(),
            he: tocItem.heCategory,
        };
    } else {
        const lastCat = displayCategories.slice(-1)[0];
        if (lastCat === "Commentary") {
            const tocItem = Sefaria.tocObjectByCategories(displayCategories.slice(0, -1));
            return {
                en: strings.formatString(strings.getString('reader.category_commentary', 'en'), { category: tocItem.category }).toUpperCase(),
                he: strings.formatString(strings.getString('reader.category_commentary', 'he'), { category: tocItem.heCategory }),
            };
        } else {
            const tocItem = Sefaria.tocObjectByCategories(displayCategories);
            return {
                en: tocItem.category.toUpperCase(),
                he: tocItem.heCategory,
            };
        }
    }
}

const getCategoryDescription = categories => {
    const aboutCategories = (categories[0] === "Talmud" && isTab(categories)) || categories[1] === MORE ?
        [categories[0]] : categories;
    const tocItem = Sefaria.tocObjectByCategories(aboutCategories);
    return {
        en: tocItem.enDesc,
        he: tocItem.heDesc,
    };
};

const hebrewContentSort = (enCats) => {
    // Sorts contents of this category by Hebrew Alphabetical
    //console.log(cats);
    const heCats = enCats.slice().map(function(item, indx) {
        item.enOrder = indx;
        return item;
    });

    // If all of the cats have a base_text_order, don't re-sort.
    if (heCats.every(c => !!c.base_text_order))   {
        return heCats;
    }
    heCats.sort(function(a, b) {
        if ("order" in a || "order" in b) {
            //positive order first, then no order, negative order last
            const aOrder = "order" in a ? -1/a.order : 0;
            const bOrder = "order" in b ? -1/b.order : 0;
            return aOrder > bOrder ? 1 : -1;

        } else if (("category" in a) !== ("category" in b)) {
            return a.enOrder > b.enOrder ? 1 : -1;

            //} else if (a.heComplete !== b.heComplete) {
            //  return a.heComplete ? -1 : 1;

        } else if (a.heTitle && b.heTitle) {
            return a.heTitle > b.heTitle ? 1 : -1;

        }
        return a.enOrder > b.enOrder ? 1 : -1;
    });
    //console.log(heCats)
    return heCats;
};

class DisplayTocItem {
    constructor({tocItem, categories, children}) {
        this.isCategory = !!tocItem.category;
        this.title = this.getTitleFromTocItem(tocItem);
        this.description = this.getDescriptionFromTocItem(tocItem);
        this.categories = categories;
        this.children = children;
        if (!this.isCategory) {
            this.oref = this.getOref(tocItem);
            this.bookTitle = tocItem.title;
        }
    }

    getTitleFromTocItem = tocItem => {
        if (this.isCategory) {
            return { en: tocItem.category, he: tocItem.heCategory };
        }
        if (extras.isExtraTitle(tocItem.title) && tocItem.heTitle) {
            // an extra book's English title is only its Hebrew name made safe for a file name
            // (אור רש"ז -> אור רש-ז): show the Hebrew name as it is - but the Sofer Library's
            // books have real English names, shown in English (QA round 14)
            const english = extras.englishTitleOf && extras.englishTitleOf(tocItem.title);
            return { en: english || tocItem.heTitle, he: tocItem.heTitle };
        }
        return { en: tocItem.title, he: tocItem.heTitle };
    };

    getDescriptionFromTocItem = tocItem => {
        // (a description in one language only is shown in the other too, rather than none: Sefaria's
        //  Hadar Zekenim has no Hebrew one, Kitzur Hadar Zekenim only an English one - 2026-12-08)
        const either = ({en, he}) => ({ en: en || he || '', he: he || en || '' });
        if (!this.isCategory && extras.isExtraTitle(tocItem.title)) {
            // a book of an extra source (Otzaria ...): what it is about (owner, 2026-12-08: Kitzur Hadar
            // Zekenim "does not show it's description"), and whether it must be downloaded before it
            // can be read (it has no online reader). Not which library it came from (owner, 2026-11-21:
            // "why do we need to mark where it came from?" - the book's contents page says so)
            const own = extras.descriptionOf ? extras.descriptionOf(tocItem.title) : {};
            let desc = either({ en: tocItem.enShortDesc || own.en, he: tocItem.heShortDesc || own.he });
            // (SoferBooks' own OCR editions: reader/BetaNote.js)
            if (extras.isBeta && extras.isBeta(tocItem.title)) {
                const label = (text, lang) => [strings.getString('beta.label', lang), text].filter(Boolean).join(' · ');
                desc = { en: label(desc.en, 'en'), he: label(desc.he, 'he') };
            }
            if (extras.isDownloaded(tocItem.title)) { return desc; }
            const badge = lang => strings.getString('extras.download_to_read_badge', lang);
            const withBadge = (text, lang) => (text ? `${text} · ${badge(lang)}` : badge(lang));
            return { en: withBadge(desc.en, 'en'), he: withBadge(desc.he, 'he') };
        }
        return either({
            en: tocItem.enShortDesc,
            he: tocItem.heShortDesc,
        });
    };

    getOref = tocItem => {
        let oref = Sefaria.history.getHistoryRefForTitle(tocItem.title);
        if (!oref) {
            oref = { ref: tocItem.firstSection };
        }
        return oref;
    };

    isNested = () => this.children?.length > 0;
    isDescriptionLong = lang => this.description[lang].split(" ").length > 5;
}

const getDisplayTocItems = (displayCategories, nestLevel, contentLang, page) => {
    const displayTocItems = [];
    const contents = displayCategories[1] === MORE ? moreOf(displayCategories[0]) : Sefaria.tocItemsByCategories(displayCategories);
    page.canOrder = page.canOrder || hasOrder(contents);
    const sortedContents = page.chrono ? chronological(contents) : contentLang === "hebrew" ? hebrewContentSort(contents) : contents;

    for (const tocItem of sortedContents) {
        if (tocItem.hidden) { continue; }
        if (tocItem.category) {
            const newCats = withoutMore(displayCategories).concat(tocItem.category);
            // Category
            if (tocItem.isPrimary || nestLevel > 0) {
                // There's just one text in this category, render the text.
                if(tocItem.contents && tocItem.contents.length === 1 && !("category" in tocItem.contents[0])) {
                    const chItem = tocItem.contents[0];
                    if (chItem.hidden) { continue; }
                    displayTocItems.push(new DisplayTocItem({ tocItem: chItem }));
                } else {
                    // Create a link to a subcategory
                    displayTocItems.push(new DisplayTocItem({ tocItem, categories: newCats }));
                }
            } else {
                const children = getDisplayTocItems(newCats, nestLevel + 1, contentLang, page);
                displayTocItems.push(new DisplayTocItem({ tocItem, categories: newCats, children }));
            }
        } else if (tocItem.isCollection) {
            // Add a Collection
            displayTocItems.push(new DisplayTocItem({ tocItem }));
        } else {
            // Add a Text
            displayTocItems.push(new DisplayTocItem({ tocItem }));
        }
    }
    return displayTocItems;
};

/** `page` ({chrono}) is told whether there is an order by years to offer (canOrder) */
const getSections = (displayCategories, nestLevel, textLanguage, page) => {
    const displayTocItems = getDisplayTocItems(displayCategories, nestLevel, textLanguage, page);
    const sections = [];
    let currentRun = [];
    for (const item of displayTocItems) {
        // Walk through content looking for runs of texts/subcats to group together into a table
        if (item.isNested()) {
            if (currentRun.length) {
                sections.push({item: null, data: currentRun});
                currentRun = [];
            }
            sections.push({item, data: item.children});
        } else {
            // this is a single text
            currentRun.push(item);
        }
    }
    if (currentRun.length) {
        sections.push({item: null, data: currentRun});
    }
    return sections;
}

export const useSectionsAndDisplayCategories = (categories) => {
    const { menuLanguage } = useGlobalState();
    const page = { chrono: useChronological(), canOrder: false };
    const displayCategories = getDisplayCategories(categories);
    const nestLevel   = displayCategories.slice(-1)[0] === "Commentary" ? 1 : 0;
    const sections = getSections(displayCategories, nestLevel, menuLanguage, page);

    return { sections, displayCategories, canOrder: page.canOrder };
}

const getTocItemOnPress = (displayTocItem, setCategories, openRef) => {
    if (displayTocItem.isCategory) {
        return () => setCategories(displayTocItem.categories);
    }

    return () => openRef(displayTocItem.oref.ref, displayTocItem.oref.versions);
};

const getSubCategoryToggle = categories => {
    const toggleEnableMap = {
        "Talmud": {
            categoryPathDepth: 2,
            subCategories: TABS["Talmud"],
            subCategoriesDisplay: [stringPair('nav.talmud_bavli'), stringPair('nav.talmud_yerushalmi')]
        },
        "Tosefta": {
            categoryPathDepth: 2,
            subCategories: TABS["Tosefta"],
            subCategoriesDisplay: [stringPair('nav.tosefta_vilna'), stringPair('nav.tosefta_lieberman')]
        },
    };
    if (!categories.length || !(categories[0] in toggleEnableMap) || categories.length !== toggleEnableMap[categories[0]]["categoryPathDepth"]) {
        return null;
    }
    const toggle = toggleEnableMap[categories[0]];
    if (!moreOf(categories[0]).length) { return toggle; }
    return {
        ...toggle,
        subCategories: [...toggle.subCategories, MORE],
        subCategoriesDisplay: [...toggle.subCategoriesDisplay, stringPair('nav.more')],
    };
};

/** Alphabetical, or by when their authors lived (bookOrder.js) */
export const OrderToggle = () => {
    const chrono = useChronological();
    const { interfaceLanguage } = useGlobalState();
    const options = [
        { name: 'usual', value: false, text: strings.nav.order_alphabetical, onPress: () => setChronological(false) },
        { name: 'chronological', value: true, text: strings.nav.order_chronological, onPress: () => setChronological(true) },
    ];
    return <View style={{marginTop: 16}}><ButtonToggleSet active={chrono} options={interfaceLanguage === 'hebrew' ? options.reverse() : options} /></View>;
};

export const SubCategoryToggle = ({displayCategories, setCategories}) => {
    const { theme } = useGlobalState();
    const toggleData = getSubCategoryToggle(displayCategories);
    if (!toggleData) { return null; }
    const options = toggleData["subCategories"].map((element, index) => {
        const toggleFunc = () => setCategories([displayCategories[0], element]); //this may need some adjustment if there ever was another toggle not at dpeth 2
        const toggleTitle = toggleData["subCategoriesDisplay"][index];
        const active = displayCategories[1] === element || (element === MORE && !isTab(displayCategories));
        return(
            <SefariaPressable onPress={toggleFunc} key={toggleTitle.en} extraStyles={[{borderBottomWidth: active ? 2 : 0, marginBottom: 17, marginRight: 10}, theme.borderDarker]}>
                <ContentTextWithFallback {...toggleTitle} extraStyles={[{textTransform: "uppercase"}, active ? theme.text : theme.tertiaryText]}/>
            </SefariaPressable>
        );
    });
    return (
        <FlexFrame dir={"row"}>
            {options}
        </FlexFrame>
    );
};


const TextCategoryHeader = ({ title, description, onBack, canOrder, displayCategories, setCategories, openRef }) => {
    const { theme } = useGlobalState();
    return (
        <FlexFrame dir={"column"}>
            <FlexFrame dir={"row"} justifyContent={"space-between"} alignItems={"center"}>
                <BackButtonRow onPress={onBack} />
                <LanguageToggleButton />
            </FlexFrame>
            <FlexFrame dir={"column"}>
                <ContentTextWithFallback {...title} extraStyles={[{fontSize: 30, marginTop: 4}, theme.text]} />
                <SubCategoryToggle displayCategories={displayCategories} setCategories={setCategories} />
            </FlexFrame>
            <InterfaceText {...description} extraStyles={[theme.tertiaryText]}/>
            {canOrder ? <OrderToggle /> : null}
            <LearningSchedulesBoxFactory categories={displayCategories} openRef={openRef} extraStyles={{marginTop: 30}}/>
        </FlexFrame>
    );
};

export const SectionHeader = ({ displayTocItem, plain=false }) => {
    if (!displayTocItem) { return null; }
    const { theme, menuLanguage } = useGlobalState();
    const { title } = displayTocItem;
    const description = plain ? { en: '', he: '' } : displayTocItem.description;
    const getTitleWithDescription = lang => {
        let str = title[lang];
        if (lang === 'en') { str = str.toUpperCase(); }
        if (plain || !description[lang] || displayTocItem.isDescriptionLong(lang)) {
            return str;
        }
        return `${str} (${description[lang]})`;
    }
    const displayTitle = {
        en: getTitleWithDescription('en'),
        he: getTitleWithDescription('he'),
    };
    const titleComponent = <ContentTextWithFallback {...displayTitle} lang={menuLanguage} extraStyles={[{fontSize: 24, paddingTop: 30}, theme.tertiaryText]} />;
    const currLangCode = menuLanguage.substring(0, 2);
    return (
        <FlexFrame dir={"column"}>
            { titleComponent }
            { !plain && displayTocItem.isDescriptionLong(currLangCode) ? (
                <InterfaceText {...description} lang={menuLanguage} extraStyles={[{fontSize: 14, marginBottom: 20}, theme.tertiaryText]}/>
            ) : null}
            <TextCategorySeparator />
        </FlexFrame>
    );
};

export const TextCategorySeparator = () => {
    const { theme } = useGlobalState();
    return <View style={[{height: 1}, theme.lighterGreyBackground]} />;
};

const pairSectionsForTablet = sections => sections.map(sec => {
    const pairs = [];
    for (let i = 0; i < sec.data.length; i += 2) {
        const pair = [sec.data[i]];
        if (i + 1 < sec.data.length) { pair.push(sec.data[i + 1]); }
        pairs.push({ isPair: true, key: `${sec.item?.title?.en || 's'}-${i}`, items: pair });
    }
    return { ...sec, data: pairs };
});

export const TextCategoryPage = ({categories, setCategories, openRef, onBack}) => {
    const { theme, menuLanguage } = useGlobalState();
    const { width } = useWindowDimensions();
    const isTablet = width >= 600;
    const isHeb = menuLanguage === 'hebrew';
    const { sections, displayCategories, canOrder } = useSectionsAndDisplayCategories(categories);
    const listSections = isTablet ? pairSectionsForTablet(sections) : sections;
    const categoryTitle = getCategoryTitle(displayCategories);
    const categoryDescription = getCategoryDescription(categories);

    return (
        <FlexFrame dir={"column"} flex={1} alignSelf={"stretch"} key={categories}>
            <CategoryColorLine category={displayCategories[0]} thickness={4} />
            <SectionList
                sections={listSections}
                stickySectionHeadersEnabled={false}
                contentContainerStyle={[{paddingHorizontal: 15}, theme.mainTextPanel]}
                ItemSeparatorComponent={TextCategorySeparator}
                ListHeaderComponent={() => (
                    <TextCategoryHeader
                        title={categoryTitle}
                        description={categoryDescription}
                        onBack={onBack}
                        canOrder={canOrder}
                        displayCategories={displayCategories}
                        categories={categories}
                        setCategories={setCategories}
                        openRef={openRef}
                    />
                )}
                renderSectionHeader={({section: { item }}) => <SectionHeader displayTocItem={item} /> }
                renderItem={({ item }) => item.isPair ? (
                    <View style={{ flexDirection: isHeb ? 'row-reverse' : 'row', justifyContent: 'space-between' }}>
                        <View style={{ width: '48.5%' }}>
                            <CategoryButton
                                title={item.items[0].title}
                                description={item.items[0].description}
                                onPress={getTocItemOnPress(item.items[0], setCategories, openRef)}
                            />
                        </View>
                        <View style={{ width: '48.5%' }}>
                            {item.items[1] ? (
                                <CategoryButton
                                    title={item.items[1].title}
                                    description={item.items[1].description}
                                    onPress={getTocItemOnPress(item.items[1], setCategories, openRef)}
                                />
                            ) : null}
                        </View>
                    </View>
                ) : (
                    <CategoryButton
                        title={item.title}
                        description={item.description}
                        onPress={getTocItemOnPress(item, setCategories, openRef)}
                    />
                )}
            />
        </FlexFrame>
    );
};
