import {Component, DataSourceForm, MaterialIcon} from "@intermesh/goui";
import {User} from "../../auth/index.js";

export abstract class AbstractSettingsPanel extends Component {
	protected user?: User;

	public form?: DataSourceForm
	constructor(itemId: string, title: string, icon:MaterialIcon) {
		super();
		this.cls = 'scroll fit';
		this.itemId = itemId;
		this.title = title;
		this.dataSet.icon = icon;
	}

	/**
	 * Show this page in the settings window of the given user. Override to hide it, for example for users without a
	 * permission.
	 *
	 * @param user The edited user
	 */
	public isVisible(user: User): boolean {
		return true;
	}

	public async save() : Promise<boolean> {
		if(this.form){
			return this.form.submit();
		}
		return Promise.resolve(true);
	}

	public async load(user:User) :Promise<any> {
		this.user = user;
		if(this.form) {
			this.form.value = user;
			this.form.currentId = user.id;
		}
		return Promise.resolve();
	}
}