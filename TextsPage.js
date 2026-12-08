import React, {useCallback, useContext}  from 'react';
import {View, FlatList, Platform, useWindowDimensions} from "react-native";
import Sefaria from "./sefaria";
import {displayRef, displayHeRef} from "./extras/schema7";
import {
    CategoryButton,
    CategoryColorLine,
    ContentTextWithFallback,
    FlexFrame,
    PageHeader,
    InterfaceText,
    SefariaPressable,
} from "./Misc";
import styles from "./Styles";
import HomeDisplayMenu from "./HomeDisplayMenu";
import {LearningSchedulesBox} from "./learningSchedules/LearningSchedulesBox";
import {useGlobalState} from "./Hooks";
import {TextCategoryPage} from "./TextCategoryPage";
import strings from "./LocalizedStrings";
import OpenTabsStrip from "./tabs/OpenTabsStrip";
import ReaderAppContext from "./context";
import SoferBooksLogo from "./SoferBooksLogo";

/**
 * SoferBooks Library home page (replaces Sefaria's texts page / feed). Top to bottom:
 *   1. Open tabs strip  - placeholder slot, see OpenTabsSlot below
 *   2. Continue reading - the most recent place in each book, from on-device history, leaving
 *                         out the books already open as tabs (they are in the strip above)
 *   3. Library          - the top-level category shelves ("Browse the library")
 *   4. Today's learning - the existing learning-schedule (calendar) items, under the shelves
 *                         (owner, 2026-11-11)
 * Choosing a category replaces the page with that category (TextCategoryPage), as before.
 */

// at most three (owner, 2026-11-11)
const CONTINUE_READING_COUNT = 3;
// Sefaria's calendar.json items, and the app's own (learningSchedules/extraSchedules.js), in calendar order
const TODAYS_LEARNING_CALENDARS = [
    'Parashat Hashavua', 'Shnayim Mikra', 'Haftarah', 'Daf Yomi', 'Daily Mishnah',
    'Daily Rambam', 'Daily Rambam (3 Chapters)', 'Mishnah Berurah Yomi', 'Chok LeYisrael',
    'Tehillim (Monthly)', 'Tehillim (Weekly)',
];

const useCategoryButtonProps = (tocItem, setCategories) => {
    const {category, heCategory, enDesc, heDesc, enShortDesc, heShortDesc} = tocItem;
    const title = {
        en: category,
        he: heCategory,
    };
    const description = {
        en: enShortDesc || enDesc,
        he: heShortDesc || heDesc,
    };
    const onPress = useCallback(() => {
        setCategories([category]);
    }, [category]);
    return {
        title, description, onPress,
    }
}

/**
 * "Open tabs" strip: a horizontal strip of the reader's open tabs, just below the logo, with the
 * same heading as the other home sections (tabs/OpenTabsStrip.js). Nothing when no tabs are open.
 */
const OpenTabsHeader = () => <HomeSectionHeader titleKey={"tabs.open_tabs"} />;
const OpenTabsSlot = () => <OpenTabsStrip Header={OpenTabsHeader} />;

// Home-page headings are set in Cinzel in English; Hebrew keeps the interface font (Cinzel is
// Latin-only). Cinzel is bundled as an Android asset font only, so iOS keeps the interface font.
const useHeadingFont = () => {
    const { interfaceLanguage } = useGlobalState();
    return interfaceLanguage === 'hebrew' || Platform.OS !== 'android' ? null : styles.homeHeadingFont;
};

const HomeSectionHeader = ({ titleKey, actionKey, onAction }) => {
    const { theme } = useGlobalState();
    const headingFont = useHeadingFont();
    return (
        <FlexFrame dir={"row"} justifyContent={"space-between"} alignItems={"center"}>
            <InterfaceText stringKey={titleKey} extraStyles={[styles.homeSectionHeader, theme.brandColorText, headingFont]}/>
            {onAction ? (
                <SefariaPressable onPress={onAction}>
                    <InterfaceText stringKey={actionKey} extraStyles={[styles.fontSize16, theme.secondaryText]}/>
                </SefariaPressable>
            ) : null}
        </FlexFrame>
    );
};

const bookOfPlace = item => item.book || Sefaria.textTitleForRef(item.ref);

/**
 * The "Continue reading" rows (pure; tested): the most recent places, leaving out every book open
 * in a tab (the "Open tabs" strip already shows it), at most CONTINUE_READING_COUNT.
 */
export const continueReadingItems = (lastPlace, tabs, count = CONTINUE_READING_COUNT) => {
    const open = new Set((tabs || []).map(t => t && t.title).filter(Boolean));
    return (lastPlace || []).filter(item => item && item.ref && !open.has(bookOfPlace(item))).slice(0, count);
};

const ContinueReading = ({ openRef, openHistory }) => {
    const { theme, readingHistory, menuLanguage } = useGlobalState();
    const { width } = useWindowDimensions();
    const isTablet = width >= 600;
    const isHeb = menuLanguage === 'hebrew';
    const { readerTabs } = useContext(ReaderAppContext);
    const items = readingHistory ? continueReadingItems(Sefaria.history.lastPlace, readerTabs?.tabs) : [];
    if (!items.length) { return null; }
    return (
        <View style={styles.homeSection}>
            <HomeSectionHeader titleKey={"home.continue_reading"} actionKey={"common.see_all"} onAction={openHistory} />
            <View style={isTablet && items.length > 1 ? { flexDirection: isHeb ? 'row-reverse' : 'row', flexWrap: 'wrap', justifyContent: 'space-between' } : undefined}>
                {items.map(item => (
                    <View key={item.ref} style={isTablet && items.length > 1 ? { width: '48.5%' } : undefined}>
                        <SefariaPressable onPress={() => openRef(item.ref, item.versions)}>
                            <View style={[styles.homeContinueRow, theme.lighterGreyBorder]}>
                                <CategoryColorLine category={Sefaria.primaryCategoryForTitle(bookOfPlace(item))} thickness={4}/>
                                <ContentTextWithFallback
                                    lang={menuLanguage}
                                    en={displayRef(item.ref, item.he_ref || item.heRef)}
                                    he={(item.he_ref || item.heRef) ? Sefaria.normHebrewRef(displayHeRef(item.ref, item.he_ref || item.heRef)) : item.ref}
                                    extraStyles={[styles.homeContinueText, theme.text]}
                                />
                            </View>
                        </SefariaPressable>
                    </View>
                ))}
            </View>
        </View>
    );
};

const TodaysLearning = ({ openRef, openLearningSchedules }) => {
    const { theme } = useGlobalState();
    const headingFont = useHeadingFont();
    return (
        <View style={styles.homeSection}>
            <LearningSchedulesBox openRef={openRef} desiredCalendarTitles={TODAYS_LEARNING_CALENDARS}>
                <FlexFrame dir={"row"} justifyContent={"space-between"}>
                    <InterfaceText stringKey={"home.todays_learning"} extraStyles={[styles.fontSize16, styles.fontBold, theme.brandColorText, headingFont]}/>
                    <SefariaPressable onPress={openLearningSchedules}>
                        <InterfaceText stringKey={"common.see_all"} extraStyles={[styles.fontSize16, theme.secondaryText]}/>
                    </SefariaPressable>
                </FlexFrame>
            </LearningSchedulesBox>
        </View>
    );
};

const TopLevelCategory = ({item: tocItem, setCategories}) => {
    const categoryButtonProps = useCategoryButtonProps(tocItem, setCategories);
    return (
        <View>
            <CategoryColorLine category={tocItem.category} thickness={4}/>
            <CategoryButton {...categoryButtonProps} />
        </View>
    );
};

const HomeLogo = () => {
    const { themeStr, interfaceLanguage } = useGlobalState();
    return <SoferBooksLogo dark={themeStr === 'black'} hebrew={interfaceLanguage === 'hebrew'} />;
};

// "Browse the library": Misc's Header, with the home-page heading font
const LibraryHeader = () => {
    const { theme } = useGlobalState();
    const headingFont = useHeadingFont();
    return <InterfaceText stringKey={"nav.browse_the_library"} extraStyles={[styles.navReHeaderText, theme.tertiaryText, headingFont]} />;
};

const HomePageHeader = ({ openRef, openHistory }) => (
    <View>
        <FlexFrame dir={"row"} justifyContent={"space-between"} alignItems={"center"}>
            <HomeLogo />
            <HomeDisplayMenu />
        </FlexFrame>
        <OpenTabsSlot />
        <ContinueReading openRef={openRef} openHistory={openHistory} />
        <PageHeader><LibraryHeader /></PageHeader>
    </View>
);

const HomePageFooter = ({ openAbout, openRef, openLearningSchedules, openShiurim }) => {
    const { theme } = useGlobalState();
    return (
        <View>
            {/* "Today's learning" sits under the library shelves (owner, 2026-11-11) */}
            <View style={styles.homeFooterLearning}>
                <TodaysLearning openRef={openRef} openLearningSchedules={openLearningSchedules} />
            </View>
            <View style={styles.homeFooter}>
                {/* the shiurim converter (owner, 2026-12-04), beside About */}
                {openShiurim ? (
                    <SefariaPressable onPress={() => openShiurim()} extraStyles={[{marginBottom: 14}]}>
                        <InterfaceText stringKey={"shiurim.title"} extraStyles={[styles.fontSize16, theme.secondaryText]}/>
                    </SefariaPressable>
                ) : null}
                <SefariaPressable onPress={openAbout}>
                    <InterfaceText stringKey={"about.about_soferbooks"} extraStyles={[styles.fontSize16, theme.secondaryText]}/>
                </SefariaPressable>
            </View>
        </View>
    );
};

export const TextsPage = ({categories, setCategories, openRef, openLearningSchedules, onBack, openAbout, openHistory, openShiurim}) => {
    const { theme, menuLanguage } = useGlobalState();
    const { width } = useWindowDimensions();
    const isTablet = width >= 600;
    const isHeb = menuLanguage === 'hebrew';

    if (categories.length) {
        return (
            <TextCategoryPage
                categories={categories}
                setCategories={setCategories}
                openRef={openRef}
                onBack={onBack}
            />
        )
    }

    const data = Sefaria.getRootTocItems();
    return (
        // outer view with flexDirection row properly bounds the FlatList so it doesn't overflow horizontally on some displays.
        <View style={{flex: 1, flexDirection: "row"}}>
            <FlatList
                key={isTablet ? 'tablet-2col' : 'phone-1col'}
                numColumns={isTablet ? 2 : 1}
                columnWrapperStyle={isTablet ? { flexDirection: isHeb ? 'row-reverse' : 'row', justifyContent: 'space-between' } : undefined}
                data={data}
                contentContainerStyle={[{paddingHorizontal: 15, alignSelf: "stretch"}, theme.mainTextPanel]}
                ListHeaderComponent={
                    <HomePageHeader
                        openRef={openRef}
                        openHistory={openHistory}
                    />
                }
                ListFooterComponent={<HomePageFooter openAbout={openAbout} openRef={openRef} openLearningSchedules={openLearningSchedules} openShiurim={openShiurim} />}
                keyExtractor={item => item.category}
                renderItem={({ item }) => (
                    <View style={isTablet ? { width: '48.5%' } : undefined}>
                        <TopLevelCategory
                            item={item}
                            setCategories={setCategories}
                        />
                    </View>
                )}
            />
        </View>
    );
};
