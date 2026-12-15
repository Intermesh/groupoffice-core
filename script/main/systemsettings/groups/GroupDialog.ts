import {FormWindow} from "../../../components/index.js";
import {comp, Fieldset, fieldset, HiddenField, hiddenfield, searchbtn, t, tbar, textfield} from "@intermesh/goui";
import {GroupUserTable} from "./GroupUserTable.js";
import {client} from "../../../jmap/index.js";
import {GroupModuleTable} from "./GroupModuleTable.js";

export class GroupDialog extends FormWindow {
	private groupUserTbl: GroupUserTable;
	private readonly membersFs: Fieldset;
	private readonly usersField: HiddenField;
	private readonly moduleTable?: GroupModuleTable;

	constructor() {
		super("Group");

		this.title = t("Group");

		this.height = 800;
		this.width = 1000;
		this.generalTab.cls = "vbox fit";

		this.generalTab.items.add(
			fieldset({},
				textfield({label: t("Name"), name: "name"})
			),
			this.usersField = hiddenfield({name: "users"}),

			this.membersFs = fieldset({
					legend: t("Members"),
					cls: "scroll",
					flex: 1
				},

				tbar({},
					"->",
					searchbtn({
						listeners: {
							input: ({text}) => {
								this.groupUserTbl.store.setFilter("search", {text: text});
								void this.groupUserTbl.store.load();
							}
						}
					})
				),

				this.groupUserTbl = new GroupUserTable(this.usersField)
			)
		);

		if (client.user.isAdmin) {
			this.moduleTable = new GroupModuleTable();

			this.cards.items.add(
				comp({
						title: t("Modules"),
						cls: "vbox fit"
					},
					tbar({},
						"->",
						searchbtn({
							listeners: {
								input: ({text}) => {
									this.moduleTable!.store.setFilter("text", {text: text});

									void this.moduleTable!.store.load();
								}
							}
						})
					),
					comp({
							cls: 'fit scroll bg-lowest',
							flex: 1
						},
						this.moduleTable
					)
				)
			);

			this.form.on("save", async () => {
				const groupId = this.form.currentId;
				if (groupId === undefined) {
					return;
				}

				await this.moduleTable!.save(groupId + "");
			});
		}


		this.addSharePanel();

		this.on("ready", (ev) => {
			// Every user is a member of "Everyone", the server refuses changes
			const isEveryone = this.form.currentId == "2";
			this.membersFs.hidden = isEveryone;
			this.usersField.disabled = isEveryone;

			this.groupUserTbl.store.setFilter('sort', {'groupMember': this.form.currentId});
			this.groupUserTbl.store.load();

			// The module permissions are only available to administrators
			this.moduleTable?.load(this.form.currentId!);
		});
	}
}