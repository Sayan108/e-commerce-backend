import bcrypt from "bcrypt";

import { config as cfg, dbs, Roles } from "../../config/index.js";

let knex;
let mongoose;
let UserM;

/* ===========================
          INIT
=========================== */
class UserModel {
  static async init(dbHandles) {
    if (cfg.db.type === dbs.MONGODB) {
      mongoose = dbHandles.mongoose;

      const userSchema = new mongoose.Schema(
        {
          name: { type: String, trim: true },
          avatar: { type: String },
          level: { type: String, default: "Bronze" },
          points: { type: Number, default: 0 },
          nextLevel: { type: Number, default: 100 },
          email: {
            type: String,
            unique: true,
            required: true,
            lowercase: true,
            trim: true,
            index: true,
          },
          password: { type: String, required: true, select: false },
          role: {
            type: String,
            enum: Object.values(Roles),
            default: Roles.CUSTOMER,
          },
          phone: { type: String, trim: true },
          cartItemCount: { type: Number, default: 0 },
          profilePicture: { type: String },
        },
        { timestamps: true },
      );

      UserM = mongoose.models.User || mongoose.model("User", userSchema);
    } else {
      knex = dbHandles.knex;
    }
  }

  /* ===========================
      PUBLIC FIELDS ONLY
=========================== */
  static get USER_PUBLIC_FIELDS() {
    return "_id name email role phone cartItemCount profilePicture avatar level points nextLevel createdAt";
  }

  /* ===========================
      CREATE USER
  ============================ */
  static async createUser({
    email,
    password,
    role = Roles.CUSTOMER,
    name,
    phone,
    avatar,
    level,
    points,
    nextLevel,
  }) {
    const hash = await bcrypt.hash(password, 10);

    if (cfg.db.type === dbs.MONGODB) {
      const user = await UserM.create({
        email: email.toLowerCase(),
        password: hash,
        role,
        name,
        phone,
        avatar,
        level,
        points,
        nextLevel,
      });

      return UserM.findById(user._id).select(this.USER_PUBLIC_FIELDS).lean();
    }

    const [id] = await knex("users").insert({
      email: email.toLowerCase(),
      password: hash,
      role,
    });

    return knex("users").where({ id }).first();
  }

  /* ===========================
      FIND BY EMAIL (AUTH)
=========================== */
  static async findByEmail(email) {
    if (cfg.db.type === dbs.MONGODB) {
      return UserM.findOne({ email: email.toLowerCase() })
        .select("+password")
        .lean();
    }

    return knex("users").where({ email: email.toLowerCase() }).first();
  }

  /* ===========================
      FIND BY ID (SAFE)
=========================== */
  static async findById(id) {
    if (cfg.db.type === dbs.MONGODB) {
      return UserM.findById(id).select(this.USER_PUBLIC_FIELDS).lean();
    }

    return knex("users").where({ id }).first();
  }

  /* ===========================
      UPDATE USER
=========================== */
  static async updateUser(id, changes) {
    delete changes.password; // ❌ never update password here

    if (cfg.db.type === dbs.MONGODB) {
      return UserM.findByIdAndUpdate(id, changes, { new: true })
        .select(this.USER_PUBLIC_FIELDS)
        .lean();
    }

    const sqlChanges = {
      name: changes.name,
      email: changes.email,
      role: changes.role,
      phone: changes.phone,
      cartItemCount: changes.cartItemCount,
      profilePicture: changes.profilePicture,
    };
    await knex("users").where({ id }).update(sqlChanges);
    return knex("users").where({ id }).first();
  }

  /* ===========================
      LIST USERS (ADMIN)
  ============================ */
  static async listUsers({
    page = 1,
    limit = 10,
    sortBy = "createdAt",
    sortOrder = "desc",
  } = {}) {
    page = Number(page);
    limit = Math.min(Number(limit), 100);
    const skip = (page - 1) * limit;

    /* ---------- MONGODB ---------- */
    if (cfg.db.type === dbs.MONGODB) {
      const sort = { [sortBy]: sortOrder === "asc" ? 1 : -1 };

      const [data, total] = await Promise.all([
        UserM.find()
          .select(this.USER_PUBLIC_FIELDS)
          .sort(sort)
          .skip(skip)
          .limit(limit)
          .lean(),
        UserM.countDocuments(),
      ]);

      return {
        data,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      };
    }

    /* ---------- SQL ---------- */
    const query = knex("users");

    const [data, count] = await Promise.all([
      query
        .clone()
        .orderBy(sortBy, sortOrder)
        .limit(limit)
        .offset(skip)
        .select(
          "id",
          "name",
          "email",
          "role",
          "phone",
          "cartItemCount",
          "profilePicture",
          "createdAt",
        ),
      query.clone().count("* as count").first(),
    ]);

    return {
      data,
      pagination: {
        total: Number(count.count),
        page,
        limit,
        totalPages: Math.ceil(count.count / limit),
      },
    };
  }

  static toApiUser(user) {
    if (!user) return null;
    const joinedDate = user.joinedDate || user.createdAt;
    const payload = {
      id: (user._id || user.id || "").toString(),
      name: user.name || "",
      email: user.email || "",
      avatar: user.avatar || user.profilePicture || "",
      level: user.level || "Bronze",
      points: typeof user.points === "number" ? user.points : 0,
      nextLevel: typeof user.nextLevel === "number" ? user.nextLevel : 100,
      joinedDate: joinedDate ? new Date(joinedDate).toISOString() : "",
    };

    if (user.phone) payload.phone = user.phone;

    return payload;
  }
}

export default UserModel;
