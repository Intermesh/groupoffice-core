import {
	ArrayUtil,
	browser,
	btn,
	checkbox, Config,
	datasourceform, FieldConfig,
	fieldset,
	radio,
	select,
	SelectField,
	t,
	textfield
} from "@intermesh/goui";
import {AbstractSettingsPanel} from "./AbstractSettingsPanel.js";
import {userSettingsPanels} from "./UserSettingsWindow.js";
import {userDS} from "../../auth";
import {languagefield} from "../../components/index.js";
import {client} from "../../jmap/index.js";
import {updateThemeColor} from "../../util/ThemeColor.js";
import {main} from "../Main.js";

userSettingsPanels.add(class Appearance extends AbstractSettingsPanel {

	constructor() {
		super("appearance", t("Appearance"), "palette");
		this.items.add(this.form = datasourceform({dataSource: userDS, cls: "autofit"},


				fieldset({legend: t("Theme"), minWidth: 300, flex: 1},
					radio({
						flex: 1,
						type:'button',
						name: "theme",
						value: 'Paper',
						options: [
							{value: 'Paper', text:'Paper'},
							{value: 'Compact', text: 'Compact'}
						]
					}),

					radio({
						flex: 1,
						name: 'themeColorScheme',
						type:'button',
						options:[
							{value:'light', text: t('Light')}, //cls:'mode-light'
							{value:'dark', text: t('Dark')},
							{value:'system', text: t('System default')}
						]}).on('setvalue',({target,newValue}) => {
							if(this.user && this.user.id != client.user.id) {
								// Don't apply another user's scheme to this page
								return;
							}
							const bcl = document.body.classList;
							['light','dark','system'].forEach(name => {
								bcl.remove(name);
							});
							bcl.add(newValue);
							if(newValue === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches) {
								bcl.add('dark');
							}
							// for the color scheme when the page starts, see index.php
							localStorage.setItem('themeColorScheme', newValue);
							updateThemeColor();
						}),

					btn({text: t('Reset windows and grids')}).on('click', e => {
						if(!this.user) return;
						// OLD FRAMEWORK CODE, refactor when clientSettings: {} property is available for User
						if(confirm(t('Are you sure you want to reset all grid columns, windows, panel sizes etc. to the factory defaults?'))){
							GO.request({url:'maintenance/resetState',
								params:{
									user_id: this.user.id
								},
								success(){document.location.reload();}
							});
						}
					})
				),
				fieldset({legend: t('Formatting'), width: 200},
					textfield({name:'listSeparator', label: t('List separator')}),
					textfield({name:'textSeparator', label: t('Text separator')}),
					textfield({name:'thousandsSeparator', label: t('Thousand separator')}),
					textfield({name:'decimalSeparator', label: t('Decimal separator')}),
					textfield({name:'currency', label: t('Currency')}),
				),

				fieldset({legend: t('Global'), minWidth: 300, flex: 1},
					select({name: 'start_module', label: t("Start in module"),
						hint: t("Without a module the first pinned tab opens"),
						options: [
							{value: "", text: "-"},
							...ArrayUtil.multiSort(main.getPanels(), [{property: "title"}]).map(p => ({value: p.id, text: p.title}))
						]
					}),
					select({name: 'max_rows_list', label:t("Maximum number of rows in lists"), options: [10, 15, 20, 25, 30, 50].map(n => {
						return {text: n + "", value: n};
					})}),
					select({name: 'sort_name', label: t("Sort names by"), options: [
						{value: 'first_name', text: t("First name")},
						{value: 'last_name', text: t("Last name")}
					]}),
					checkbox({name: 'enableSendShortcut',label:t("Use shortcut to send forms")+` (${browser.isMac() ? "⌘" : "Ctrl"} + Enter)`}),
					checkbox({name: 'show_smilies',label: t("Show smilies")}),
					checkbox({name: 'auto_punctuation',label: t("Capital after punctuation")}),
					checkbox({name: 'confirmOnMove',label: t("Show confirmation dialog on move"),
						hint: t("When this is on and items are moved by dragging, confirmation is requested")}),
				),
				fieldset({legend: t("Regional"), minWidth: 300, flex: 1},
					timezonefield(),
					languagefield(),
					dateformatfield(),
					timeformatfield(),
					checkbox({name: 'shortDateInList',label: t("Use short format for date and time in lists")}),
					firstweekdayfield(),
					holidaysetfield()
				)
			))

	}
});

export function timezonefield(config?: FieldConfig<SelectField>) {
	return select({name: 'timezone', label: t("Timezone"), options: Intl.supportedValuesOf('timeZone').map(tz => {return {value: tz, text: tz};}), ...config});
}

export function dateformatfield(config?: FieldConfig<SelectField>) {
	return 	select({name: 'dateFormat', label: t("Date format"), options: [
			{value: 'd-m-Y', text: t("Day-Month-Year",'users','core')},
			{value: 'm/d/Y', text: t("Month/Day/Year",'users','core')},
			{value: 'd/m/Y', text: t("Day/Month/Year",'users','core')},
			{value: 'd.m.Y', text: t("Day.Month.Year",'users','core')},
			{value: 'Y-m-d', text: t("Year-Month-Day",'users','core')},
			{value: 'Y.m.d', text: t("Year.Month.Day",'users','core')}
		], ...config});
}

/**
 * Select the set of public holidays, used by the calendar, absence and registration modules
 */
export function holidaysetfield(config?: FieldConfig<SelectField>) {
	const sets: {iso: string, label: string}[] = GO.lang?.holidaySets ?? [];
	return select({name: 'holidayset', label: t("Holidays"), options: sets.map(s => {
			return {value: s.iso, text: s.label};
		}), ...config});
}

export function timeformatfield(config?: FieldConfig<SelectField>) {
	return 	select({name: 'timeFormat', label: t("Time format"), options:[
			{value: 'G:i', text: t('24 hour format','users','core')},
			{value: 'g:i a', text: t('12 hour format','users','core')}
		], ...config});
}

export function firstweekdayfield(config?: FieldConfig<SelectField>) {
	return 	select({name: 'firstWeekday', label: t("First weekday"), options:[
			{value: 0, text:  t('Sunday','users','core')},
			{value: 1, text: t('Monday','users','core')}
		], ...config});
}