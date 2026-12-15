import { openScheduleRef } from '../reader/inlineCommentaryPrefs';
import React, { useContext } from 'react';
import ReaderAppContext from '../context';
import {View, useWindowDimensions} from "react-native";
import {
    ContentTextWithFallback,
    FlexFrame,
    GreyBoxFrame, InterfaceText,
    LoadingView,
    SefariaPressable,
} from "../Misc";
import {useGlobalState} from "../Hooks";
import {useCalendarItems} from "./useCalendarItems";
import styles from "../Styles";
import {stringPair} from "../LocalizedStrings";
import {LimudTick} from "../tracker/ReaderMark";

/**
 * Learning schedules box to insert wherever a sidebar element can go on the site. A bit more modular than BasicLearningSchedulesBox.
 * @param openRef
 * @param desiredCalendarTitles: list of calendar titles to display
 * @param children: element to display above the learning schedules
 * @returns {JSX.Element}
 * @constructor
 */
export const LearningSchedulesBox = ({openRef, desiredCalendarTitles, children}) => {
    const { theme } = useGlobalState();
    const { calendarLoaded } = useCalendarItems();
    const loadedLearningSchedules = (
        <View>
            <View style={[styles.learningSchedulesBorder, theme.lightGreyBorder]}>
                { children }
            </View>
            <LearningScheduleTable desiredCalendarTitles={desiredCalendarTitles} openRef={openRef} />
        </View>
    );
    return (
        <View style={{marginHorizontal: -15}}>
            <GreyBoxFrame>
                { calendarLoaded ? loadedLearningSchedules : <LoadingView />}
            </GreyBoxFrame>
        </View>
    );
};

/**
 * Simple learning schedule box to insert wherever a sidebar element can go on the site
 * @param openRef
 * @param desiredCalendarTitles: list of calendar titles to display
 * @param titleKey: key for LocalizedStrings.js
 * @returns {JSX.Element}
 * @constructor
 */
const BasicLearningScheduleBox = ({ openRef, desiredCalendarTitles, titleKey }) => {
    const { theme } = useGlobalState();
    return (
        <LearningSchedulesBox openRef={openRef} desiredCalendarTitles={desiredCalendarTitles}>
            <FlexFrame dir={"row"} justifyContent={"flex-start"}>
                <InterfaceText stringKey={titleKey} extraStyles={[styles.fontSize16, styles.fontBold, theme.tertiaryText]} />
            </FlexFrame>
        </LearningSchedulesBox>
    );
};

const WeeklyTorahPortion = ({ openRef }) => <BasicLearningScheduleBox openRef={openRef} desiredCalendarTitles={['Parashat Hashavua', 'Haftarah']} titleKey={"learning_schedules.weekly_torah_portion"} />;
const DafYomi = ({ openRef }) => <BasicLearningScheduleBox openRef={openRef} desiredCalendarTitles={['Daf Yomi']} titleKey={"learning_schedules.daf_yomi"} />;

const getLearningSchedulesBoxComponent = categories => {
    const path = categories.join("|");
    const components = {
        "Tanakh": WeeklyTorahPortion,
        "Talmud|Bavli":  DafYomi,
    };

    return components[path];
}

export const LearningSchedulesBoxFactory = ({ categories, openRef, extraStyles=[]}) => {
    const Component = getLearningSchedulesBoxComponent(categories);
    if (!Component) { return null; }
    return (
        <View style={extraStyles}>
            <Component openRef={openRef} />
        </View>
    );
};

const LearningScheduleTable = ({ desiredCalendarTitles, openRef }) => {
    const { calendarItems } = useCalendarItems();
    const { interfaceLanguage } = useGlobalState();
    const { width } = useWindowDimensions();
    const isTablet = width >= 600;
    const isHeb = interfaceLanguage === 'hebrew';
    const filteredCalendarItems = getFilteredCalendarItems(calendarItems, desiredCalendarTitles);
    if (isTablet && filteredCalendarItems.length > 1) {
        return (
            <View style={{ flexDirection: isHeb ? 'row-reverse' : 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
                {filteredCalendarItems.map(item => (
                    <View key={item.title.en} style={{ width: '48.5%' }}>
                        <LearningScheduleRow calendarItem={item} openRef={openRef} />
                    </View>
                ))}
            </View>
        );
    }
    return (
        <FlexFrame dir={"column"}>
            {filteredCalendarItems.map(item => (
                <LearningScheduleRow key={item.title.en} calendarItem={item} openRef={openRef} />
            ))}
        </FlexFrame>
    );
};

// What a row shows for an item: its own summary (Chok LeYisrael: "Toldot, Tuesday"), else its
// readings joined (Daily Rambam, 3 chapters: "Neighbors 13-14, Agents and Partners 1")
export const rowSubtitle = calendarItem => {
    if (calendarItem.summary) { return calendarItem.summary; }
    const subs = calendarItem.subs || [];
    return { en: subs.map(s => s.en).join(', '), he: subs.map(s => s.he).join(', ') };
};

const LearningScheduleRow = ({ calendarItem, openRef }) => {
    const { theme } = useGlobalState();
    const { openScheduleItem } = useContext(ReaderAppContext);
    const hasRef = !!(calendarItem.refs && calendarItem.refs.length);
    // opens the first reading in the schedule's own tab; a day with several readings (Chok
    // LeYisrael) shows them there as a sequence (learningSchedules/scheduleSequence.js)
    const onPress = () => { if (hasRef) { openScheduleRef(calendarItem, 0, openRef, openScheduleItem); } };
    const displayTitle = calendarItem.title.en === "Parashat Hashavua" ? stringPair('common.torah') : calendarItem.title
    const { en, he } = rowSubtitle(calendarItem);
    return (
        <SefariaPressable onPress={onPress}>
            {/* the schedule's name and the day's reading on one line: their first lines share a baseline
                (the reading's book font sat lower than the name - owner, 2026-12-11: "the days learning
                right side and left side aren't aligned"), with room between two rows when a name wraps */}
            <FlexFrame dir={"row"} justifyContent={"space-between"} alignItems={"baseline"} paddingVertical={4}>
                <LimudTick schedule={calendarItem.title.en} />
                <InterfaceText {...displayTitle} extraStyles={[styles.flex1, styles.fontSize16, {marginEnd: 8}, theme.tertiaryText]} />
                <ContentTextWithFallback en={en} he={he} extraStyles={[styles.flex1, theme.text]} />
            </FlexFrame>
        </SefariaPressable>
    );
};

const getFilteredCalendarItems = (calendarItems, desiredCalendarTitles) => {
    const desiredCalendarTitlesSet = new Set(desiredCalendarTitles);
    // an item with no reference to open (a link to the website only) is left out of the box
    return calendarItems.filter(item => desiredCalendarTitlesSet.has(item.title.en) && item.refs && item.refs.length);
};
